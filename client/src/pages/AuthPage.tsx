import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Scissors } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Notice } from "../components/Feedback";
import { useAuth } from "../hooks/useAuth";
import { ApiError, apiRequest, type SessionUser } from "../lib/api";

type AuthMode = "sign-in" | "customer" | "technician";

const authSchema = z.object({
  name: z.string().trim().max(80).optional(),
  email: z.string().trim().email("Enter a valid email address.").max(254),
  password: z.string().min(10, "Use at least 10 characters.").max(128),
  phone: z.string().trim().max(30).optional(),
  businessName: z.string().trim().max(120).optional(),
  description: z.string().trim().max(1200).optional(),
  experienceYears: z.number().int().min(0).max(60).optional(),
});

type AuthValues = z.infer<typeof authSchema>;

function schemaForMode(mode: AuthMode) {
  return authSchema.superRefine((value, context) => {
    if (mode !== "sign-in" && (!value.name || value.name.length < 2)) {
      context.addIssue({ code: "custom", path: ["name"], message: "Enter your name." });
    }
    if (mode === "technician" && (!value.businessName || value.businessName.length < 2)) {
      context.addIssue({ code: "custom", path: ["businessName"], message: "Enter your professional or shop name." });
    }
    if (mode === "technician" && (!value.description || value.description.length < 20)) {
      context.addIssue({ code: "custom", path: ["description"], message: "Add at least 20 characters about your services." });
    }
  });
}

function dashboardPath(user: SessionUser) {
  return user.role === "ADMIN" ? "/admin" : user.role === "TECHNICIAN" ? "/technician" : "/customer";
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const auth = useAuth();
  const { data: session } = auth;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const isSignIn = mode === "sign-in";
  const isTechnician = mode === "technician";
  const { register, handleSubmit, formState: { errors } } = useForm<AuthValues>({
    resolver: zodResolver(schemaForMode(mode)),
    defaultValues: { experienceYears: 0 },
  });
  const mutation = useMutation({
    mutationFn: async (values: AuthValues) => {
      if (isSignIn) {
        return apiRequest<{ user: SessionUser }>("/auth/login", {
          method: "POST",
          body: { email: values.email, password: values.password },
        });
      }
      if (isTechnician) {
        return apiRequest<{ user: SessionUser }>("/auth/register/technician", {
          method: "POST",
          body: {
            name: values.name ?? "",
            email: values.email,
            password: values.password,
            phone: values.phone || undefined,
            businessName: values.businessName ?? "",
            description: values.description ?? "",
            experienceYears: values.experienceYears ?? 0,
          },
        });
      }
      return apiRequest<{ user: SessionUser }>("/auth/register", {
        method: "POST",
        body: { name: values.name ?? "", email: values.email, password: values.password, phone: values.phone || undefined },
      });
    },
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({ queryKey: ["auth"] });
      navigate((location.state as { from?: string } | null)?.from ?? dashboardPath(response.user), { replace: true });
    },
  });

  const sessionIsUnauthorized =
    auth.isError && auth.error instanceof ApiError && auth.error.status === 401;
  if (session?.user && !sessionIsUnauthorized) return <Navigate to={dashboardPath(session.user)} replace />;

  return (
    <main id="main-content" className="auth-page">
      <Link to="/" className="brand-lockup auth-brand"><span className="brand-mark"><Scissors size={18} /></span><span>MR FIX IT</span></Link>
      <Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to the service index</Link>
      <section className="auth-sheet">
        <div className="auth-copy">
          <span className="section-mark">{isSignIn ? "RETURNING USER" : isTechnician ? "TECHNICIAN LISTING" : "CUSTOMER ACCOUNT"}</span>
          <h1>{isSignIn ? "Welcome back." : isTechnician ? "Put your services on the map." : "Keep your repair requests together."}</h1>
          <p>{isSignIn
            ? "Sign in to manage your repair work."
            : isTechnician
              ? "Create your profile, choose your service areas, then submit it for admin review."
              : "Save service addresses, compare technicians and keep track of booking requests."}</p>
        </div>
        <form className="auth-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          {!isSignIn && (
            <label><span className="field-label">Your name</span><input autoComplete="name" className="pattern-input" {...register("name")} />{errors.name && <span className="field-error">{errors.name.message}</span>}</label>
          )}
          <label><span className="field-label">Email address</span><input autoComplete="email" type="email" spellCheck={false} className="pattern-input" {...register("email")} />{errors.email && <span className="field-error">{errors.email.message}</span>}</label>
          {!isSignIn && (
            <label><span className="field-label">Phone (optional)</span><input autoComplete="tel" type="tel" className="pattern-input" {...register("phone")} /></label>
          )}
          <label><span className="field-label">Password</span><input autoComplete={isSignIn ? "current-password" : "new-password"} type="password" className="pattern-input" {...register("password")} />{errors.password && <span className="field-error">{errors.password.message}</span>}</label>
          {isTechnician && (
            <>
              <label><span className="field-label">Shop or professional name</span><input className="pattern-input" {...register("businessName")} />{errors.businessName && <span className="field-error">{errors.businessName.message}</span>}</label>
              <label><span className="field-label">Years of experience</span><input type="number" min={0} max={60} className="pattern-input" {...register("experienceYears", { valueAsNumber: true })} /></label>
              <label><span className="field-label">Describe your services</span><textarea rows={4} className="pattern-input" {...register("description")} />{errors.description && <span className="field-error">{errors.description.message}</span>}</label>
            </>
          )}
          {mutation.isError && (
            <div className="notice notice-error" role="alert">
              {mutation.error instanceof ApiError ? mutation.error.message : "The request could not be completed. Try again."}
            </div>
          )}
          {isTechnician && <Notice tone="info">New technician listings are pending until an administrator reviews them. This is a listing review, not a background check.</Notice>}
          <button type="submit" className="button button-primary auth-submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Please wait…" : isSignIn ? "Sign in" : "Create account"}
            {!mutation.isPending && <ArrowRight size={17} aria-hidden="true" />}
          </button>
          <p className="auth-switch">
            {isSignIn
              ? <>New to Mr Fix It? <Link to="/register">Create a customer account</Link>.</>
              : <>Already have an account? <Link to="/sign-in">Sign in</Link>.</>}
          </p>
          {!isSignIn && !isTechnician && <p className="auth-switch">Repair professional? <Link to="/register/technician">Create a technician listing</Link>.</p>}
        </form>
      </section>
    </main>
  );
}
