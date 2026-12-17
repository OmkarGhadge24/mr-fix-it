import { useQuery } from "@tanstack/react-query";
import { apiRequest, type SessionUser } from "../lib/api";

interface SessionResponse {
  user: SessionUser;
}

export function useAuth() {
  return useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => apiRequest<SessionResponse>("/auth/me"),
    retry: false,
    staleTime: 60_000,
  });
}
