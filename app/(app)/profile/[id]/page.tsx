"use client";

import { use } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/page-header";
import { UserAvatar } from "@/components/common/user-avatar";
import { PageLoading } from "@/components/api/load-state";
import { EmptyState } from "@/components/common/empty-state";
import { API_MODE } from "@/lib/api/mode";
import { usePersonProfile } from "@/lib/api/profile";
import { useStore } from "@/lib/store";
import { useCurrentUser, useTenant } from "@/lib/session";
import { loadState } from "@/lib/sources/load";

/** One person's profile page: photo, name, role and school. */
export default function PersonProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  if (API_MODE) return <ServerPerson id={id} />;
  return <DemoPerson id={id} />;
}

function ServerPerson({ id }: { id: string }) {
  const query = usePersonProfile(id);
  const data = query.data;
  if (!data) return <PageLoading state={loadState(true, query)} />;
  return <PersonCard name={data.name} username={data.username} color={data.avatar_color} src={data.avatar_url ?? undefined} role={data.role.name} school={data.school_name ?? undefined} />;
}

function DemoPerson({ id }: { id: string }) {
  const me = useCurrentUser();
  const { school } = useTenant();
  const users = useStore((s) => s.users);
  const roles = useStore((s) => s.roles);
  const schools = useStore((s) => s.schools);
  const user = users.find((u) => u.id === id);
  if (!user) return <EmptyState title="Profile not found" description="That person isn't in this workspace." />;
  const sameSchool = !user.schoolId || user.schoolId === me?.user.schoolId || user.schoolId === school?.id || me?.portal === "super-admin";
  if (!sameSchool && user.id !== me?.user.id) return <EmptyState title="Profile not found" description="You can open profiles of people at your school." />;
  const role = roles.find((r) => r.id === user.roleId);
  const home = schools.find((s) => s.id === user.schoolId);
  return <PersonCard name={user.name} username={user.username} color={user.avatarColor} src={user.avatarUrl} role={role?.name} school={home?.name} />;
}

function PersonCard({ name, username, color, src, role, school }: { name: string; username?: string; color: string; src?: string; role?: string; school?: string }) {
  return (
    <>
      <PageHeader title={name} description="Profile" />
      <Card className="max-w-md">
        <CardContent className="flex flex-col items-center py-8 text-center">
          <UserAvatar name={name} color={color} src={src} size="xl" />
          <p className="mt-3 text-lg font-semibold" data-no-translate>
            {name}
          </p>
          {username && (
            <p className="text-sm text-muted-foreground" data-no-translate>
              {username}
            </p>
          )}
          {role && (
            <Badge className="mt-2" variant="secondary">
              {role}
            </Badge>
          )}
          {school && <p className="mt-2 text-sm text-muted-foreground">{school}</p>}
        </CardContent>
      </Card>
    </>
  );
}
