import Link from "next/link";
import { btn, Notice, Shell } from "@/components/ui";

export default function AuthErrorPage() {
  return (
    <Shell title="Link not valid">
      <Notice tone="error" title="This link did not work">
        <p>
          It may have expired or already been used. Open the link in the same
          browser you used to ask for it, or ask for a new one.
        </p>
        <Link href="/login" className={`${btn.plain} mt-3`}>
          Back to log in
        </Link>
      </Notice>
    </Shell>
  );
}
