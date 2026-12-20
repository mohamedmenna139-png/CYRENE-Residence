import { BadRequestException, Controller, Get, Param, Post, Res, UploadedFile, UseInterceptors, NotFoundException, ForbiddenException } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { randomBytes } from "crypto";
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { extname, join, resolve } from "path";
import { Role } from "@prisma/client";
import { Roles } from "../auth/decorators/roles.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

type Actor = { sub: string };
const allowed = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const extensionByMime: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "application/pdf": ".pdf" };

@Roles(Role.ADMIN, Role.OWNER, Role.WORKER, Role.SECURITY, Role.FAMILY)
@Controller("media")
export class MediaController {
  constructor(private readonly prisma: PrismaService) {}

  @Post("upload")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_req, file, cb) => allowed.has(file.mimetype) ? cb(null, true) : cb(new BadRequestException("Only JPG, PNG, WEBP and PDF files are accepted"), false) }))
  async upload(@UploadedFile() file: any, @CurrentUser() actor: Actor) {
    if (!file?.buffer?.length) throw new BadRequestException("Select a file to upload");
    const bytes: Buffer = file.buffer;
    const signatureValid = file.mimetype === "image/jpeg" ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : file.mimetype === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : file.mimetype === "image/webp" ? bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
      : file.mimetype === "application/pdf" ? bytes.toString("ascii", 0, 4) === "%PDF" : false;
    if (!signatureValid) throw new BadRequestException("File content does not match its declared type");
    const storageName = `${randomBytes(20).toString("hex")}${extensionByMime[file.mimetype]}`;
    const directory = resolve(process.env.MEDIA_STORAGE_DIR || join(process.cwd(), "uploads"));
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, storageName), file.buffer, { flag: "wx" });
    const asset = await this.prisma.mediaAsset.create({ data: { uploadedById: actor.sub, originalName: String(file.originalname || "attachment").slice(0, 255), storageName, mimeType: file.mimetype, sizeBytes: file.size } });
    return { id: asset.id, originalName: asset.originalName, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes, url: `/media/${asset.id}` };
  }

  /**
   * Narrow, record-linked access for files the requester did not upload:
   * their own profile photo, a receipt on their own payment, or an attachment
   * on a service request they own or are assigned to as the worker.
   */
  private async isAuthorizedUse(id: string, userId: string): Promise<boolean> {
    const url = `/media/${id}`;
    const records = await this.prisma.$queryRaw<{ kind: string; entityId: string }[]>`
      SELECT "kind","entityId" FROM "AdminRecord"
      WHERE ("kind" IN ('owners','workers','security-staff') AND "data"->>'profilePhotoUrl' = ${url})
         OR ("kind" = 'payments' AND "data"->>'receiptUrl' = ${url})
         OR ("kind" = 'services' AND "data"->'attachments' @> ${JSON.stringify([{ id }])}::jsonb)
      LIMIT 20`;
    for (const r of records) {
      if (r.kind === "owners" && await this.prisma.owner.count({ where: { id: r.entityId, userId } })) return true;
      if (r.kind === "workers" && await this.prisma.worker.count({ where: { id: r.entityId, userId } })) return true;
      if (r.kind === "security-staff" && await this.prisma.securityStaff.count({ where: { id: r.entityId, userId } })) return true;
      if (r.kind === "payments" && await this.prisma.payment.count({ where: { id: r.entityId, owner: { userId } } })) return true;
      if (r.kind === "services" && await this.prisma.serviceRequest.count({ where: { id: r.entityId, OR: [{ owner: { userId } }, { task: { worker: { userId } } }] } })) return true;
    }
    return false;
  }

  @Get(":id")
  async download(@Param("id") id: string, @CurrentUser() actor: Actor, @Res() response: any) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id }, include: { messageAttachments: { include: { message: true } } } });
    if (!asset) throw new NotFoundException("Attachment not found");
    const isUploader = asset.uploadedById === actor.sub;
    const isMessageParticipant = asset.messageAttachments.some(link => link.message.senderId === actor.sub || link.message.recipientId === actor.sub);
    const taskUse = await this.prisma.task.findFirst({
      where: { OR: [{ beforePhotoUrl: `/media/${id}` }, { afterPhotoUrl: `/media/${id}` }] },
      include: { worker: { include: { user: { select: { id: true } } } }, serviceRequest: { include: { owner: { include: { user: { select: { id: true } } } } } } },
    });
    const isTaskParticipant = !!taskUse && (taskUse.worker.user.id === actor.sub || taskUse.serviceRequest.owner.user.id === actor.sub);
    const actorUser = await this.prisma.user.findUnique({ where: { id: actor.sub }, select: { role: true } });
    if (!isUploader && !isMessageParticipant && !isTaskParticipant && actorUser?.role !== Role.ADMIN && !(await this.isAuthorizedUse(id, actor.sub))) throw new ForbiddenException("You cannot access this attachment");
    const directory = resolve(process.env.MEDIA_STORAGE_DIR || join(process.cwd(), "uploads"));
    const filePath = join(directory, asset.storageName);
    if (!existsSync(filePath)) throw new NotFoundException("Attachment file is missing from storage");
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("Content-Type", asset.mimeType);
    response.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(asset.originalName)}`);
    response.sendFile(filePath);
  }
}
