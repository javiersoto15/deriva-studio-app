import { useMemo, type AnchorHTMLAttributes } from "react";
import { Link, useLocation, useNavigate } from "react-router";

export { useParams } from "react-router";
export const usePathname = () => useLocation().pathname;
export function useSearchParams() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function useRouter() {
  const navigate = useNavigate();
  return useMemo(() => ({
    push: (to: string) => navigate(to),
    replace: (to: string) => navigate(to, { replace: true }),
    back: () => navigate(-1),
    // Member routes are already in the installed bundle.
    prefetch: () => Promise.resolve()
  }), [navigate]);
}

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string; prefetch?: boolean; scroll?: boolean; replace?: boolean;
};

export default function NativeLink({ href, prefetch, scroll, ...props }: Props) {
  return <Link to={href} {...props} />;
}
