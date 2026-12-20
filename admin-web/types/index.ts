export type Owner = {
  id: string;
  name: string;
  email: string;
  unit: string;
  unitType: "APARTMENT" | "STUDIO" | "UNIT" | "VILLA";
  paymentStatus: "PAID" | "PENDING" | "OVERDUE";
};

export type ServiceRequest = {
  id: string;
  title: string;
  unit: string;
  status: "PENDING" | "ASSIGNED" | "IN_PROGRESS" | "COMPLETED";
  worker?: string;
};

export type Announcement = {
  id: string;
  title: string;
  body: string;
  tag: "Event" | "Maintenance" | "Facilities" | "General";
  createdAt: string;
};

export type VisitorLogEntry = {
  id: string;
  name: string;
  unit: string;
  type: "Guest" | "Delivery";
  checkedInAt: string;
  checkedOutAt?: string;
};

export type Complaint = {
  id: string;
  title: string;
  owner: string;
  status: "OPEN" | "IN_REVIEW" | "RESOLVED";
};

export type Appointment = {
  id: string;
  ownerName: string;
  reason: string;
  scheduledAt: string;
};
