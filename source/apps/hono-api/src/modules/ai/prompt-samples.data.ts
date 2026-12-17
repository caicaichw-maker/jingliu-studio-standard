export type PromptSample = {
	id: string;
	scene: string;
	commandType: string;
	title: string;
	nodeKind: "image" | "composeVideo" | "storyboard";
	prompt: string;
	description?: string;
	inputHint?: string;
	outputNote?: string;
	keywords: string[];
};

// 将官方/自定义提示词样例格式化为适合嵌入 SYSTEM_PROMPT 的文案片段。
export function formatPromptSample(sample: PromptSample): string {
	const lines: string[] = [];
	lines.push(
		`【${sample.scene} · ${sample.commandType}】${sample.title}（${
			sample.nodeKind
		}）`,
	);
	lines.push(sample.prompt);

	const meta: string[] = [];
	if (sample.inputHint) {
		meta.push(`输入建议：${sample.inputHint}`);
	}
	if (sample.outputNote) {
		meta.push(`输出特征：${sample.outputNote}`);
	}
	if (sample.keywords?.length) {
		meta.push(`关键词：${sample.keywords.join(" / ")}`);
	}
	if (meta.length) {
		lines.push(meta.join("；"));
	}

	return lines.join("\n");
}

// 软件预置示例已移除；自定义提示词由持久化存储维护。
export const PROMPT_SAMPLES: PromptSample[] = [];

type PromptScore = { sample: PromptSample; score: number };

export function matchPromptSamples(
	query: string | undefined | null,
	limit = 3,
): PromptSample[] {
	const haystack = (query || "").trim().toLowerCase();
	if (!haystack) return [];

	const scored: PromptScore[] = PROMPT_SAMPLES.map((sample) => {
		let score = 0;
		const normalizedPrompt = sample.prompt.toLowerCase();
		const normalizedTitle = sample.title.toLowerCase();
		const normalizedScene = sample.scene.toLowerCase();
		const normalizedCommand = sample.commandType.toLowerCase();

		if (haystack.includes(normalizedTitle)) score += 3;
		if (haystack.includes(normalizedScene)) score += 1;
		if (haystack.includes(normalizedCommand)) score += 2;
		if (
			haystack.includes(
				normalizedPrompt.slice(
					0,
					Math.min(12, normalizedPrompt.length),
				),
			)
		) {
			score += 1;
		}

		for (const keyword of sample.keywords) {
			if (!keyword) continue;
			const normalizedKeyword = keyword.toLowerCase();
			if (normalizedKeyword && haystack.includes(normalizedKeyword)) {
				score += 3;
			}
		}

		if (score === 0) {
			const fallbackSignals: Array<[string, number]> = [
				["海报", sample.scene.includes("海报") ? 1.5 : 0.5],
				["风格", sample.scene.includes("风格") ? 1.4 : 0.3],
				["商品", sample.scene.includes("商品") ? 1.2 : 0],
				["文字", sample.scene.includes("文字") ? 1.2 : 0],
			];
			fallbackSignals.forEach(([token, weight]) => {
				if (!weight) return;
				if (haystack.includes(token)) {
					score += weight;
				}
			});
		}

		return { sample, score };
	}).filter((entry) => entry.score > 0);

	return scored
		.sort((a, b) => b.score - a.score)
		.slice(0, limit)
		.map((entry) => entry.sample);
}
