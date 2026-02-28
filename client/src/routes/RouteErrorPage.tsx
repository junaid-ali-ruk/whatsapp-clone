import { Link, isRouteErrorResponse, useRouteError } from "react-router";

function extractMessage(error: unknown): string {
  if (isRouteErrorResponse(error)) {
    const responseData = error.data as { message?: string } | undefined;
    if (responseData?.message) {
      return responseData.message;
    }

    return `${error.status} ${error.statusText}`;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Unexpected application error.";
}

export function RouteErrorPage() {
  const error = useRouteError();
  const message = extractMessage(error);

  return (
    <main className="min-h-screen bg-[#f3f2f1] px-4 py-10 text-[#242424]">
      <div className="mx-auto w-full max-w-[680px] rounded bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.12)]">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-[#605e5c]">{message}</p>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded bg-[#0078D4] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#005a9e]"
          >
            Retry
          </button>
          <Link
            to="/auth/login"
            className="rounded border border-[#d1d1d1] bg-white px-4 py-2 text-sm font-medium text-[#242424] transition-colors hover:bg-[#f3f2f1]"
          >
            Go to Login
          </Link>
        </div>
      </div>
    </main>
  );
}
