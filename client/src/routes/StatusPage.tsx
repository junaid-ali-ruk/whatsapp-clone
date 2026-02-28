import { Link, redirect, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AuthApiRequestError, fetchAuthProfile } from "../lib/auth/api";
import type { AuthenticatedUser } from "../lib/auth/types";

type StatusLoaderData = {
  user: AuthenticatedUser;
};

export async function statusLoader(_: LoaderFunctionArgs): Promise<StatusLoaderData | Response> {
  try {
    return await fetchAuthProfile();
  } catch (error) {
    if (error instanceof AuthApiRequestError && (error.status === 401 || error.status === 0)) {
      return redirect("/auth/login");
    }

    throw error;
  }
}

export function StatusPage() {
  const { user } = useLoaderData<StatusLoaderData>();

  return (
    <main className="min-h-screen bg-[#f3f2f1] px-4 py-10 text-[#242424]">
      <div className="mx-auto w-full max-w-[860px] rounded bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.12)]">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Status</h1>
            <p className="mt-1 text-sm text-[#605e5c]">Dummy status page for {user.firstName}.</p>
          </div>
          <Link
            to="/"
            className="rounded bg-[#0078D4] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#005a9e]"
          >
            Back to Chat
          </Link>
        </div>

        <div className="space-y-3">
          <div className="rounded border border-[#edebe9] bg-[#faf9f8] p-4 text-sm text-[#605e5c]">
            No status updates yet.
          </div>
          <div className="rounded border border-[#edebe9] bg-[#faf9f8] p-4 text-sm text-[#605e5c]">
            This page is intentionally dummy and ready for future status features.
          </div>
        </div>
      </div>
    </main>
  );
}
