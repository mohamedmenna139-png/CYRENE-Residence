"use client";
import { useParams } from "next/navigation";
import { StaffProfile } from "@/components/data/StaffProfile";

export default function SecurityStaffProfilePage() {
  const { id } = useParams<{ id: string }>();
  return <StaffProfile kind="security-staff" id={id} />;
}
