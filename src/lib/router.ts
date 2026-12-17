import { useCallback, useEffect, useState } from "react";

const routePath = () => window.location.pathname.replace(/\/$/, "") || "/";
export function useRouter(initialPath?: string) {
  const [path, setPath] = useState(
    () =>
      initialPath ?? (typeof window === "undefined" ? "/" : routePath()),
  );

  useEffect(() => {
    const onPop = () => setPath(routePath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback(
    (to: string) => {
      const [target, hash] = to.split("#");
      const nextPath = target || "/";
      const samePage = nextPath === routePath();

      if (!samePage) {
        window.history.pushState({}, "", to);
        setPath(nextPath);
      } else if (nextPath === "/analyst" && !hash && window.location.hash) {
        window.location.hash = "";
      } else if (hash) {
        window.history.replaceState({}, "", to);
      }

      // Let the new page paint before looking for the anchor.
      requestAnimationFrame(() => {
        if (hash) document.getElementById(hash)?.scrollIntoView({ behavior: "smooth" });
        else if (!samePage) window.scrollTo(0, 0);
      });
    },
    [],
  );

  return { path, navigate };
}
