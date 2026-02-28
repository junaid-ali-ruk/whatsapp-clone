import { Link, redirect, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AuthApiRequestError, fetchAuthProfile } from "../lib/auth/api";
import { fetchUserProfile } from "../lib/chat/api";
import type { AuthenticatedUser } from "../lib/auth/types";
import type { ChatUserProfile } from "../lib/chat/types";

type ProfileLoaderData = {
  viewer: AuthenticatedUser;
  profile: ChatUserProfile;
};

function formatJoined(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString([], {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export async function profileLoader({ params }: LoaderFunctionArgs): Promise<ProfileLoaderData | Response> {
  try {
    const auth = await fetchAuthProfile();
    const targetUserId = params.userId ?? auth.user.id;

    if (targetUserId === auth.user.id) {
      return {
        viewer: auth.user,
        profile: {
          id: auth.user.id,
          firstName: auth.user.firstName,
          lastName: auth.user.lastName,
          email: auth.user.email,
          joinedAt: auth.user.createdAt,
        },
      };
    }

    const profile = await fetchUserProfile(targetUserId);
    return {
      viewer: auth.user,
      profile: profile.profile,
    };
  } catch (error) {
    if (error instanceof AuthApiRequestError && (error.status === 401 || error.status === 0)) {
      return redirect("/auth/login");
    }
    if (error instanceof AuthApiRequestError && (error.status === 403 || error.status === 404)) {
      return redirect("/");
    }

    throw error;
  }
}

export function ProfilePage() {
  const { viewer, profile } = useLoaderData<ProfileLoaderData>();
  const isSelf = viewer.id === profile.id;

  return (
    <main className="min-h-screen bg-[#f3f2f1] px-4 py-10 text-[#242424]">
      <div className="mx-auto w-full max-w-[860px] rounded bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.12)]">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">{isSelf ? "My Profile" : "User Profile"}</h1>
            <p className="mt-1 text-sm text-[#605e5c]">
              {isSelf ? "Your account details" : "Chat user details"}
            </p>
          </div>
          <Link
            to="/"
            className="rounded bg-[#0078D4] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#005a9e]"
          >
            Back to Chat
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Info label="First Name" value={profile.firstName} />
          <Info label="Last Name" value={profile.lastName} />
          <Info label="Email" value={profile.email} />
          <Info label="Joined" value={formatJoined(profile.joinedAt)} />
        </div>
      </div>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-[#edebe9] bg-[#faf9f8] p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-[#605e5c]">{label}</p>
      <p className="mt-1 text-sm">{value}</p>
    </div>
  );
}
