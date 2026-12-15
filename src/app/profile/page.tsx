import type { Metadata } from "next";
import { ProfileView } from "./view";

export const metadata: Metadata = { title: "Profile & settings" };

export default function ProfilePage() {
  return <ProfileView />;
}
