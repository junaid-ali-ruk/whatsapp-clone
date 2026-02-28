import { Link, redirect, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AuthApiRequestError, fetchAuthProfile } from "../lib/auth/api";
import type { AuthenticatedUser } from "../lib/auth/types";

type SettingsLoaderData = {
  user: AuthenticatedUser;
};

export async function settingsLoader(_: LoaderFunctionArgs): Promise<SettingsLoaderData | Response> {
  try {
    return await fetchAuthProfile();
  } catch (error) {
    if (error instanceof AuthApiRequestError && (error.status === 401 || error.status === 0)) {
      return redirect("/auth/login");
    }

    throw error;
  }
}

export function SettingsPage() {
  const { user } = useLoaderData<SettingsLoaderData>();

  return (
    <main className="min-h-screen bg-[#f3f2f1] px-4 py-10 text-[#242424]">
      <div className="mx-auto w-full max-w-[860px] rounded bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.12)]">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Settings</h1>
            <p className="mt-1 text-sm text-[#605e5c]">Dummy settings page for {user.firstName}.</p>
          </div>
          <Link
            to="/"
            className="rounded bg-[#0078D4] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#005a9e]"
          >
            Back to Chat
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <SettingCard title="Notifications" description="Enabled (dummy)" />
          <SettingCard title="Privacy" description="Friends only (dummy)" />
          <SettingCard title="Theme" description="Light (dummy)" />
          <SettingCard title="Language" description="English (dummy)" />
        </div>
      </div>
    </main>
  );
}

function SettingCard({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded border border-[#edebe9] bg-[#faf9f8] p-4">
      <p className="text-sm font-semibold text-[#242424]">{title}</p>
      <p className="mt-1 text-sm text-[#605e5c]">{description}</p>
    </div>
  );
}
