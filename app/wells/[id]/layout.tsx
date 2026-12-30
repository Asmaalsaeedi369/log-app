import { Suspense } from "react";

// The well screens read the well ID from the URL, which is only known at
// request time, so they render inside a Suspense boundary.
export default function WellLayout({ children }: LayoutProps<"/wells/[id]">) {
  return (
    <Suspense
      fallback={
        <p role="status" className="px-4 py-8 text-center font-semibold text-slate-700">
          Loading well…
        </p>
      }
    >
      {children}
    </Suspense>
  );
}
