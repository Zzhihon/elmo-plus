import { IconArrowUpRight, IconChartBar, IconMessageCircle, IconSparkles } from "@tabler/icons-react";
import { useRouteContext } from "@tanstack/react-router";
import type { ClientConfig } from "@workspace/config/types";

/** Sign-in pitch for a single-tenant GEO instance. It describes the customer's own workspace. */
export function GeoWelcomePanel() {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const appName = context.clientConfig?.branding?.name ?? "GEO 工作台";

	return (
		<div className="flex flex-1 flex-col justify-between gap-8">
			<div>
				<p className="font-mono text-[10px] uppercase leading-none tracking-[0.2em] text-[#0183E4]">GEO 工作台</p>
				<h2 className="mt-4 text-3xl font-semibold leading-[1.2] tracking-tight text-balance">
					看清品牌在 AI 回答里的位置
				</h2>
				<p className="mt-3 text-sm leading-relaxed text-muted-foreground">
					登录 {appName}，查看主流 AI 平台上的品牌曝光、与竞品的差距，以及下一步可以改进的地方。
				</p>
			</div>

			<ul className="space-y-5">
				{ITEMS.map((item) => (
					<li key={item.title} className="flex items-start gap-3">
						<span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#DA3704]/10 text-[#B62D02]">
							<item.icon className="size-4" />
						</span>
						<div>
							<p className="text-sm font-medium">{item.title}</p>
							<p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
						</div>
					</li>
				))}
			</ul>

			<div className="rounded-lg border bg-card p-5">
				<p className="text-sm font-medium">登录后可查看</p>
				<p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted-foreground">
					{["曝光看板", "AI 对话模拟", "提升建议", "竞品对比"].map((name) => (
						<span key={name} className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1">
							{name}
							<IconArrowUpRight className="size-3" />
						</span>
					))}
				</p>
			</div>
		</div>
	);
}

const ITEMS = [
	{
		title: "国产主流 AI 的曝光率",
		description: "按周汇总豆包、DeepSeek、通义千问、腾讯元宝等平台的有效回答，看到品牌被提到的比例与趋势。",
		icon: IconChartBar,
	},
	{
		title: "与竞品的差距",
		description: "用同一组买家问题对比品牌和竞品，找出谁被优先推荐、引用了哪些来源。",
		icon: IconMessageCircle,
	},
	{
		title: "具体的改进建议",
		description: "指出官网缺少哪类内容，例如产品手册或交付案例，并给出可执行的补充清单。",
		icon: IconSparkles,
	},
];
