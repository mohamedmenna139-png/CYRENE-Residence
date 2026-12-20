/** Readable names for audit action codes. Unknown codes are shown as stored. */
const ACTIONS: Record<string, [string, string]> = {
  "auth.login": ["تسجيل دخول", "Signed in"], "auth.logout": ["تسجيل خروج", "Signed out"], "auth.refresh": ["تجديد الجلسة", "Session renewed"],
  "auth.change_password": ["تغيير كلمة المرور", "Changed password"], "auth.update_user_status": ["تغيير حالة حساب", "Changed account status"],
  "control.create": ["إضافة سجل", "Created a record"], "control.update": ["تعديل سجل", "Updated a record"], "control.reset_password": ["إعادة تعيين كلمة مرور", "Reset a password"],
  "control.cancel_invite": ["إلغاء دعوة QR", "Cancelled a QR invitation"], "accounts.suspend": ["إيقاف حساب", "Suspended an account"], "accounts.reactivate": ["إعادة تفعيل حساب", "Reactivated an account"],
  "services.assign": ["إسناد مهمة", "Assigned a task"], "services.create": ["إنشاء طلب خدمة", "Created a service request"], "services.cancel": ["إلغاء طلب خدمة", "Cancelled a service request"],
  "operations.assign": ["إسناد مهمة", "Assigned a task"], "operations.add_unit": ["إضافة وحدة لمالك", "Added a unit to an owner"],
  "workforce.task.approved": ["اعتماد مهمة", "Approved a task"], "workforce.task.rejected": ["إعادة مهمة للتعديل", "Returned a task"], "workforce.shift.create": ["جدولة وردية", "Scheduled a shift"],
  "workforce.create_worker": ["إضافة عامل", "Added a worker"], "workforce.update_worker": ["تعديل بيانات عامل", "Updated a worker"],
  "owners.create": ["إضافة مالك", "Added an owner"], "owners.transfer_unit": ["نقل ملكية وحدة", "Transferred a unit"], "records.update": ["تعديل ملف", "Updated a profile"],
  "security.qr.verify": ["دخول زائر بدعوة QR", "Guest entered with QR"], "security.qr.create": ["إصدار دعوة QR", "Issued a QR invitation"],
  "security.visitor.enter": ["تسجيل دخول زائر", "Logged a visitor entry"], "security.visitor.exit": ["تسجيل خروج زائر", "Logged a visitor exit"],
  "security.incident.create": ["تسجيل حادث", "Reported an incident"], "security.incident.resolve": ["إغلاق حادث", "Resolved an incident"],
  "management.message.send": ["إرسال رسالة", "Sent a message"], "management.emergency.create": ["بلاغ طوارئ", "Raised an emergency"], "management.emergency.ack": ["استلام بلاغ طوارئ", "Acknowledged an emergency"],
  "management.emergency.resolve": ["إغلاق بلاغ طوارئ", "Resolved an emergency"], "management.facility.create": ["إضافة مرفق", "Added a facility"], "management.facility.toggle": ["تغيير إتاحة مرفق", "Changed facility availability"],
  "management.booking.create": ["حجز مرفق", "Booked a facility"], "management.booking.status": ["تحديث حجز", "Updated a reservation"],
  "operations.community.remove": ["حذف منشور", "Removed a post"], "operations.community.remove_comment": ["حذف تعليق", "Removed a comment"],
};
const ENTITIES: Record<string, [string, string]> = {
  owners: ["مالك", "Owner"], Owner: ["مالك", "Owner"], workers: ["عامل", "Worker"], Worker: ["عامل", "Worker"], "security-staff": ["فرد أمن", "Security officer"], units: ["وحدة", "Unit"], Unit: ["وحدة", "Unit"],
  catalog: ["خدمة", "Service"], services: ["طلب خدمة", "Service request"], ServiceRequest: ["طلب خدمة", "Service request"], Task: ["مهمة", "Task"], facilities: ["مرفق", "Facility"], bookings: ["حجز", "Reservation"],
  announcements: ["إعلان", "Announcement"], complaints: ["شكوى", "Complaint"], appointments: ["موعد", "Appointment"], payments: ["دفعة", "Payment"], community: ["منشور", "Post"], incidents: ["حادث", "Incident"],
  invitations: ["دعوة QR", "QR invitation"], QrInvite: ["دعوة QR", "QR invitation"], VisitorLog: ["زائر", "Visitor"], User: ["مستخدم", "User"], Session: ["جلسة", "Session"], Management: ["الإدارة", "Management"], WorkerShift: ["وردية", "Shift"],
};
export const actionLabel = (code: string, ar: boolean) => ACTIONS[code]?.[ar ? 0 : 1] ?? code;
export const entityLabel = (code: string, ar: boolean) => ENTITIES[code]?.[ar ? 0 : 1] ?? code;
