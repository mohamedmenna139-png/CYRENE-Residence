"use client";
import { useParams } from "next/navigation";
import { StaffProfile } from "@/components/data/StaffProfile";

export default function WorkerProfilePage() {
  const { id } = useParams<{ id: string }>();
  return <StaffProfile kind="workers" id={id} />;
}
