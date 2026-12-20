# Cyrene backend 4.0 — deployment notes

## Migration and Prisma Client

Run these commands from the backend API directory after installing the patch:

```powershell
npm install
# npm install synchronizes package-lock and installs @types/multer for the upload interceptor
npx prisma validate
npx prisma generate
npx prisma migrate deploy
npm run build
```

The new migration is `20261216090000_mobile_v4_operations`. It is additive and preserves existing records. Back up the database before applying it, and apply it first in the isolated test environment.

## New backend areas

- `POST /media/upload`, `GET /media/:id`: authenticated, MIME/signature-checked attachment storage (JPG, PNG, WEBP, PDF; 10 MB maximum). Persist the `uploads` directory or configure `MEDIA_STORAGE_DIR` to a persistent volume.
- `POST /notifications/devices`, `DELETE /notifications/devices`: register/unregister mobile FCM tokens.
- `PushService`: Firebase Cloud Messaging HTTP v1 delivery for management messages, emergencies, new task assignments, security incidents and parcel events.
- `/security/patrols`, `/security/patrol/checkpoints`, `/security/shifts/*`: patrol and handover lifecycle. Administrators can review all patrols and shifts; security users see their own history.
- `/me/tasks/:id/notes`, `/me/tasks/:id/location`, `/me/offline-sync`, `/me/performance`, `/me/shifts`: worker operations.
- `/workforce/tasks/pending-approval`, `/workforce/tasks/:id/approve`, `/workforce/tasks/:id/reject`, `/workforce/shifts`: supervisor and workforce administration.

## Firebase server configuration

Set the following backend environment variables using a Firebase service account with the Firebase Cloud Messaging API enabled:

```env
FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-...@your-firebase-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"
MEDIA_STORAGE_DIR=./uploads
```

Do not commit the service-account key or real `.env` file. If Firebase is not configured, in-app `ManagementNotice` records still persist; push delivery is skipped/best-effort and is not represented as successful.

## Security and operational notes

- Media downloads require the uploader, the related chat participants, the task's assigned worker, the owning resident, or an administrator.
- Patrol GPS is recorded only when the OS grants location permission. A checkpoint visit can still be logged without coordinates.
- Worker offline operations are transactionally idempotent per `(userId, operationId)` and accept up to 100 operations per request.
- Worker task completion is set to `PENDING` supervisor approval. Rejection reopens the task for correction; approval records the reviewer and timestamp.
- The mobile patch includes the worker-side review status and the backend supervisor endpoints. The Admin web UI must consume the new `/workforce/tasks/pending-approval` and review endpoints to present the supervisor approval queue.
