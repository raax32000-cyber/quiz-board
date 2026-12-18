import { Link } from "@tanstack/react-router";

const LINK =
  "text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:font-medium data-[status=active]:text-foreground";

/** The app's two sections, for AppShell's `nav`. */
export function AppNav() {
  return (
    <nav className="flex items-center gap-4">
      <Link to="/" className={LINK} activeOptions={{ exact: true }}>
        Games
      </Link>
      <Link to="/categories" className={LINK}>
        Categories
      </Link>
    </nav>
  );
}
