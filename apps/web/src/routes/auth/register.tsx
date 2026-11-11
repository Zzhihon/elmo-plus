/**
 * /auth/register - Account registration page
 *
 * Available in local mode for the single bootstrap signup and in cloud mode
 * for public self-serve signup. Cloud requires email verification before
 * sign-in and also offers Google OAuth.
 */

import { IconBrandGoogle } from "@tabler/icons-react";
import { createFileRoute, Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { CLOUD_ENTRY_PRICE_USD } from "@workspace/config/plans";
import type { ClientConfig } from "@workspace/config/types";
import { authClient } from "@workspace/lib/auth/client";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Separator } from "@workspace/ui/components/separator";
import { useState } from "react";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { geoText, useGeoCustomerBranding } from "@/components/auth/geo-branding";
import { SalesFooterLinks, SalesPanel } from "@/components/auth/sales-panel";
import FullPageCard from "@/components/full-page-card";
import { LegalConsentNotice } from "@/components/legal-consent-notice";
import { CAPTCHA_FAILED_MESSAGE, CaptchaError, isCaptchaRejection, useTurnstile } from "@/hooks/use-turnstile";
import { type AttributionParams, attributionParams } from "@/lib/attribution";
import { safeReturnTo } from "@/lib/return-to";
import { buildTitle, getAppName } from "@/lib/route-head";

export const Route = createFileRoute("/auth/register")({
	validateSearch: (search: Record<string, unknown>): { returnTo?: string } & AttributionParams => ({
		...(typeof search.returnTo === "string" ? { returnTo: search.returnTo } : {}),
		...attributionParams(search),
	}),
	head: ({ match }) => {
		const appName = getAppName(match);
		return {
			meta: [{ title: buildTitle("Sign up", { appName }) }, { name: "description", content: "Create an account." }],
		};
	},
	component: RegisterPage,
});

function RegisterPage() {
	const search = Route.useSearch();
	const { returnTo } = search;
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const canRegister = context.clientConfig?.canRegister ?? false;

	if (!canRegister) {
		window.location.href = "/auth/login";
		return null;
	}

	return (
		<RegisterForm
			returnTo={returnTo}
			attribution={attributionParams(search)}
			isCloud={context.clientConfig?.mode === "cloud"}
			hasUsers={context.clientConfig?.hasUsers ?? false}
		/>
	);
}

export function RegisterForm({
	returnTo,
	attribution,
	isCloud,
	hasUsers,
}: {
	returnTo?: string;
	attribution?: AttributionParams;
	isCloud?: boolean;
	/** A local instance before its bootstrap signup has nowhere to send an existing account. */
	hasUsers?: boolean;
}) {
	const navigate = useNavigate();
	const geo = useGeoCustomerBranding();
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [pendingVerification, setPendingVerification] = useState(false);
	const turnstile = useTurnstile();
	const source = isCloud ? "cloud-signup" : "self-hosted-signup";

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		setLoading(true);

		try {
			const result = await authClient.signUp.email({
				email,
				password,
				name,
				...(isCloud && { callbackURL: safeReturnTo(returnTo) }),
				fetchOptions: { headers: await turnstile.getCaptchaHeaders() },
			});

			if (result.error) {
				setError(
					isCaptchaRejection(result.error) ? CAPTCHA_FAILED_MESSAGE : (result.error.message ?? "Registration failed"),
				);
				setLoading(false);
				return;
			}

			if (isCloud) {
				setPendingVerification(true);
				setLoading(false);
				return;
			}

			navigate({ to: returnTo ?? "/app" });
		} catch (err) {
			setError(err instanceof CaptchaError ? err.message : "Something went wrong. Please try again.");
			setLoading(false);
		}
	}

	if (pendingVerification) {
		return <CheckYourEmail email={email} returnTo={returnTo} />;
	}

	return (
		<AuthSplitLayout
			title={geo ? "创建管理员账号" : isCloud ? "Start tracking your AI visibility" : "Create your admin account"}
			subtitle={
				geo
					? "这个账号用于管理当前 GEO 工作台。"
					: isCloud
						? `Plans start at $${CLOUD_ENTRY_PRICE_USD}/mo. Cancel any time.`
						: "This is the owner account for your self-hosted instance."
			}
			pitch={<SalesPanel variant={isCloud ? "cloud" : "self-hosted"} source={source} />}
			footer={<SalesFooterLinks source={source} />}
		>
			{isCloud && (
				<div className="space-y-4 w-full pb-4">
					<Button
						type="button"
						variant="outline"
						className="w-full"
						onClick={() => authClient.signIn.social({ provider: "google", callbackURL: safeReturnTo(returnTo) })}
					>
						<IconBrandGoogle className="size-4" />
						Continue with Google
					</Button>
					<LegalConsentNotice action="continuing with Google" />
					<div className="flex items-center gap-3">
						<Separator className="flex-1" />
						<span className="text-xs text-muted-foreground">or</span>
						<Separator className="flex-1" />
					</div>
				</div>
			)}
			<form onSubmit={handleSubmit} className="space-y-4 w-full">
				{error && (
					<Alert variant="destructive">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}
				<div className="space-y-2">
					<Label htmlFor="name">{geoText(geo, "姓名", "Name")}</Label>
					<Input
						id="name"
						type="text"
						placeholder={geoText(geo, "请输入姓名", "Your name")}
						value={name}
						onChange={(e) => setName(e.target.value)}
						required
						autoComplete="name"
						autoFocus
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="email">{geoText(geo, "邮箱", "Email")}</Label>
					<Input
						id="email"
						type="email"
						placeholder={geoText(geo, "请输入邮箱", "you@example.com")}
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						required
						autoComplete="email"
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="password">{geoText(geo, "密码", "Password")}</Label>
					<Input
						id="password"
						type="password"
						placeholder={geoText(geo, "设置密码", "Create a password")}
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						required
						autoComplete="new-password"
						minLength={isCloud ? 8 : 6}
					/>
				</div>
				{turnstile.widget}
				<Button type="submit" className="w-full" disabled={loading}>
					{loading ? geoText(geo, "创建中…", "Creating account...") : geoText(geo, "创建账号", "Create account")}
				</Button>
				<LegalConsentNotice action="creating an account" />
			</form>
			{hasUsers && (
				<p className="text-sm text-muted-foreground pt-4">
					{geoText(geo, "已有账号？", "Already have an account?")}{" "}
					<Link
						to="/auth/login"
						search={{ ...(returnTo ? { returnTo } : {}), ...attribution }}
						className="text-primary hover:underline font-medium"
					>
						Sign in
					</Link>
				</p>
			)}
		</AuthSplitLayout>
	);
}

function CheckYourEmail({ email, returnTo }: { email: string; returnTo?: string }) {
	const [resending, setResending] = useState(false);
	const [resendError, setResendError] = useState<string | null>(null);
	const turnstile = useTurnstile();

	async function handleResend() {
		setResending(true);
		setResendError(null);
		try {
			const result = await authClient.sendVerificationEmail({
				email,
				callbackURL: safeReturnTo(returnTo),
				fetchOptions: { headers: await turnstile.getCaptchaHeaders() },
			});
			if (isCaptchaRejection(result.error)) setResendError(CAPTCHA_FAILED_MESSAGE);
			else if (result.error) setResendError(result.error.message ?? "Couldn't resend the email. Please try again.");
		} catch (err) {
			setResendError(err instanceof CaptchaError ? err.message : "Something went wrong. Please try again.");
		} finally {
			setResending(false);
		}
	}

	return (
		<FullPageCard title="Check your email" subtitle={`We sent a verification link to ${email}`}>
			<div className="space-y-4 w-full">
				<p className="text-sm text-muted-foreground text-center">
					Click the link in the email to verify your address and get started. The link expires, so verify soon.
				</p>
				{resendError && (
					<Alert variant="destructive">
						<AlertDescription>{resendError}</AlertDescription>
					</Alert>
				)}
				{turnstile.widget}
				<Button type="button" variant="outline" className="w-full" onClick={handleResend} disabled={resending}>
					{resending ? "Sending..." : "Resend verification email"}
				</Button>
			</div>
		</FullPageCard>
	);
}
