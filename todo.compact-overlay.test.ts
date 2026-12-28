import { buildSessionEntries, createMockCtx, createMockPi, makeTodoToolResult } from "@juicesharp/rpiv-test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import registerTodo from "./index.js";
import { __resetState } from "./todo.js";

const identityTheme = {
	fg: (_c: string, s: string) => s,
	bg: (_c: string, s: string) => s,
	bold: (s: string) => s,
	strikethrough: (s: string) => s,
};

function completedBranch() {
	return buildSessionEntries([
		makeTodoToolResult({
			action: "update",
			params: { id: 1, status: "completed" },
			tasks: [{ id: 1, subject: "done", status: "completed" }],
			nextId: 2,
		}),
	]);
}

beforeEach(() => __resetState());
afterEach(() => __resetState());

describe("session_compact — completed overlay tasks", () => {
	it("stays hidden across compaction, while session_tree resets the hidden state", async () => {
		const { pi, captured } = createMockPi();
		registerTodo(pi);
		const sessionStart = captured.events.get("session_start")?.[0];
		const agentStart = captured.events.get("agent_start")?.[0];
		const sessionCompact = captured.events.get("session_compact")?.[0];
		const sessionTree = captured.events.get("session_tree")?.[0];
		if (!sessionStart || !agentStart || !sessionCompact || !sessionTree) {
			throw new Error("todo lifecycle handlers were not registered");
		}

		const ctx = createMockCtx({
			branch: completedBranch(),
			hasUI: true,
			sessionId: "compact-session",
		});
		await sessionStart({} as never, ctx as never);

		const setWidget = ctx.ui.setWidget as ReturnType<typeof vi.fn>;
		const factory = setWidget.mock.calls[0][1] as (
			tui: { requestRender: () => void },
			theme: typeof identityTheme,
		) => { render: (width: number) => string[] };
		const widget = factory({ requestRender: vi.fn() }, identityTheme);
		expect(widget.render(200).join("\n")).toContain("done");

		// Next turn starts: the completed task rendered last turn is hidden.
		await agentStart({} as never, ctx as never);
		expect(widget.render(200)).toEqual([]);

		// A compaction refresh (e.g. blackhole's deferred settled-run compaction)
		// must not un-hide the completed task.
		await sessionCompact({} as never, ctx as never);
		expect(widget.render(200)).toEqual([]);

		// Branch navigation still resets the display state and shows it once.
		await sessionTree({} as never, ctx as never);
		expect(widget.render(200).join("\n")).toContain("done");
	});
});
