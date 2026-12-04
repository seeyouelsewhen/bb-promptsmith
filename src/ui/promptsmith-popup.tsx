// The Promptsmith popup. The rewrite runs in a seeded aside fork of the thread (server: promptsmith-server.ts); bb's own ThreadChat shows it
// live. Replace draft, Send and Revise act on the fork's latest answer, which the server reads. The fork is archived when the popup is closed.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  experimental_Icon as Icon,
  experimental_useRpcQuery,
  experimental_useThread,
  ThreadChat,
  useComposer,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { promptsmithContract, type PromptsmithDirectives } from "../panel-contract.js";
import type { Action } from "../usage-log.js";
import { checkRewrite, leadingDirectives, rewriteOf, toggleDirective } from "../promptsmith-draft.js";

export const POPUP_ID = "promptsmith";
const failure = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Chip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "warning" }) {
  return (
    <span
      className={
        tone === "warning"
          ? "inline-flex items-center gap-1 rounded-sm bg-warning/10 px-1.5 py-0.5 text-2xs leading-none text-warning-text"
          : "inline-flex items-center gap-1 rounded-sm border border-border bg-muted/40 px-1.5 py-0.5 text-2xs leading-none text-subtle-foreground"
      }
    >
      {children}
    </span>
  );
}

function Notice({ tone, children }: { tone: "warning" | "error"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "rounded-md border border-destructive/20 bg-destructive/5 px-2.5 py-1.5 text-xs text-destructive-text"
          : "rounded-md border border-warning/20 bg-warning/5 px-2.5 py-1.5 text-xs text-warning-text"
      }
    >
      {children}
    </p>
  );
}

/** The directive list sits inside the popup, not in a portal: a menu in a portal takes focus out of the popup, and bb closes the popup then. */
function DirectiveList({
  directives,
  chosen,
  folder,
  onToggle,
}: {
  directives: PromptsmithDirectives["directives"];
  chosen: string[];
  folder: string;
  onToggle: (name: string) => void;
}) {
  return (
    <ul
      role="listbox"
      aria-label="Directives"
      className="max-h-40 w-full min-w-0 overflow-y-auto rounded-md border border-border bg-surface-recessed p-1"
    >
      {directives.length === 0 ? (
        <li className="px-2 py-1.5 text-xs text-subtle-foreground">No directives yet. Add a .md file to {folder}.</li>
      ) : (
        directives.map((d) => (
          <li key={d.name} role="option" aria-selected={chosen.includes(d.name)}>
            <button
              type="button"
              disabled={d.broken}
              onClick={() => onToggle(d.name)}
              className="flex w-full min-w-0 flex-col items-start gap-0.5 rounded px-2 py-1.5 text-left hover:bg-state-hover disabled:opacity-50"
            >
              <span className="flex w-full items-center gap-1.5 text-xs font-medium">
                +{d.name}
                {chosen.includes(d.name) && <Icon name="Check" className="size-3" />}
                {d.research && <Chip>research</Chip>}
                {d.builtin && <Chip>built-in</Chip>}
                {d.broken && <Chip tone="warning">invalid front matter</Chip>}
              </span>
              <span className="line-clamp-2 text-2xs text-subtle-foreground">{d.description}</span>
            </button>
          </li>
        ))
      )}
    </ul>
  );
}

export function PromptsmithPopup() {
  const composer = useComposer();
  const threadId = composer.scope.kind === "thread" ? composer.scope.threadId : null;
  if (!threadId) return <p className="p-3 text-xs text-subtle-foreground">Promptsmith rewrites drafts in a thread.</p>;
  return <Popup threadId={threadId} />;
}

function Popup({ threadId }: { threadId: string }) {
  const composer = useComposer();
  const rpc = useRpc<typeof promptsmithContract>();
  const [text, setText] = useState(() => composer.text);
  const [forkId, setForkId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [researching, setResearching] = useState(false);
  const [picking, setPicking] = useState(false);
  const [rewriteAnyway, setRewriteAnyway] = useState(false);
  const [leftAsIs, setLeftAsIs] = useState(false);
  const session = useRef<{ forkId: string | null; draft: string } | null>(null);
  const outcome = useRef<{ action: Action; text: string }>({ action: "dismiss", text: "" });
  const unmounting = useRef(false);
  const menu = experimental_useRpcQuery({
    contract: promptsmithContract,
    method: "directives",
    input: { threadId },
  });
  const { directives, draft } = useMemo(() => leadingDirectives(text), [text]);
  const feedbackRef = useRef<HTMLInputElement>(null);

  // Tells the server what happened to a rewrite (or to a draft left as written): it logs that when asked to, and archives the fork.
  const finish = useCallback(
    (forkId: string | null, draft: string, action: Action, text: string) =>
      void rpc.call("finish", { threadId, forkId, action, text, draft }).catch(() => undefined),
    [rpc, threadId],
  );
  useEffect(
    () => () => {
      unmounting.current = true;
    },
    [],
  );

  // Starts a rewrite for the text; a new directive set ends the previous one and starts another.
  useEffect(() => {
    if (!draft) return;
    let cancelled = false;
    setError(null);
    setForkId(null);
    setLeftAsIs(false);
    outcome.current = { action: "dismiss", text: "" };
    rpc
      .call("start", { threadId, draft, directives, rewriteAnyway })
      .then(({ forkId: id, research, leftAsIs: left }) => {
        if (cancelled) return finish(id, draft, "restart", "");
        session.current = { forkId: id, draft };
        setResearching(research);
        setForkId(id);
        setLeftAsIs(left);
        if (left) outcome.current = { action: "left-as-is", text: draft };
      })
      .catch((e) => !cancelled && setError(failure(e)));
    return () => {
      cancelled = true;
      const ended = session.current;
      session.current = null;
      if (ended)
        finish(
          ended.forkId,
          ended.draft,
          unmounting.current ? outcome.current.action : "restart",
          outcome.current.text,
        );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId, text, rewriteAnyway]);

  const status = experimental_useThread(forkId ?? "").thread?.status;
  // The Revise field is the focus home: it takes focus when the popup opens and again when the rewrite settles.
  useEffect(() => {
    feedbackRef.current?.focus({ preventScroll: true });
  }, [forkId, status]);
  const working = forkId !== null && status !== "idle" && status !== "error";
  // The answer is read again each time the fork settles (a revision settles it once more), so the query key carries that count.
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    if (forkId && !working) setSettled((n) => n + 1);
  }, [forkId, working]);
  const answer = experimental_useRpcQuery({
    contract: promptsmithContract,
    method: "answer",
    input: { forkId: forkId ?? "", settled },
    enabled: forkId !== null && !working,
  });
  const latest = forkId && !working ? (answer.data?.text ?? "") : "";
  const result = latest ? rewriteOf(latest) : null;
  const refusal = result && "refusal" in result ? result.refusal : null;
  const rewritten = result && "text" in result ? result.text : null;
  const check = rewritten ? checkRewrite(draft, rewritten) : null;
  // A rewrite over the length cap cannot be used: the server already sent it back once, so the user shortens it with Revise.
  const usable = check?.overCap ? null : rewritten;

  const replace = () => {
    if (!usable) return;
    outcome.current = { action: "replace", text: usable };
    composer.replace({ text: usable, mentions: [] });
    composer.experimental_closePopup();
  };
  const send = async () => {
    if (!usable) return;
    outcome.current = { action: "send", text: usable };
    composer.replace({ text: usable, mentions: [] });
    composer.experimental_closePopup();
    await composer.submit({ experimental_mode: "queue-if-active" }).catch(() => undefined);
  };
  const sendAsIs = async () => {
    outcome.current = { action: "left-as-is-send", text: draft };
    composer.experimental_closePopup();
    await composer.submit({ experimental_mode: "queue-if-active" }).catch(() => undefined);
  };
  const revise = () => {
    const value = feedback.trim();
    if (!value || !forkId || working) return;
    setFeedback("");
    void rpc.call("revise", { forkId, feedback: value }).catch((e) => setError(failure(e)));
  };
  const stop = () => {
    // Interrupts the fork's turn; its partial answer stays.
    if (forkId) {
      session.current = { forkId: null, draft };
      void rpc.call("finish", { threadId, forkId, action: "restart", text: "", draft }).then(
        () => setForkId(null),
        (e) => setError(failure(e)),
      );
    }
  };

  return (
    <div
      className="flex w-full min-w-0 flex-col gap-2.5 p-3 outline-none"
      onMouseDown={(event) => {
        // Like the prompt library's popup: the Revise field is the focus home and a press on anything else must not take focus from it. bb closes a composer popup once focus lands on the editor.
        if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
      }}
      role="dialog"
      aria-label="Promptsmith"
    >
      <div className="flex items-center gap-1.5">
        <Icon name="WandSparkles" className="size-3.5 text-muted-foreground" />
        <h2 className="flex-1 text-sm font-semibold text-foreground">Promptsmith</h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 w-6 px-0"
          aria-label="Close"
          onClick={() => composer.experimental_closePopup()}
        >
          <Icon name="X" className="size-3.5" />
        </Button>
      </div>
      <section className="min-w-0 space-y-1" aria-label="Draft">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-medium text-muted-foreground">Draft</h3>
          {directives.map((name) => (
            <Chip key={name}>+{name}</Chip>
          ))}
        </div>
        <p className="max-h-24 w-full min-w-0 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-surface-recessed px-2.5 py-2 text-xs text-foreground/90">
          {draft || "The draft is empty. Type a draft in the composer first."}
        </p>
      </section>

      <section className="min-w-0 space-y-1" aria-label="Rewrite" aria-live="polite">
        <div className="flex items-center gap-1.5">
          <h3 className="flex-1 text-xs font-medium text-muted-foreground">
            Rewrite{researching && working ? " · may look things up" : ""}
          </h3>
          {working && <Icon name="Loader" className="size-3 animate-spin text-muted-foreground" />}
        </div>
        {leftAsIs ? (
          <p className="rounded-md border border-border bg-card px-3 py-2.5 text-xs text-muted-foreground">
            Short follow-up: left as is
          </p>
        ) : forkId ? (
          <div className="h-64 w-full min-w-0 overflow-hidden rounded-md border border-border bg-card">
            <ThreadChat key={`${forkId}:${settled}`} threadId={forkId} variant="timeline" layout="contained" />
          </div>
        ) : !error && draft ? (
          <div className="space-y-2 rounded-md border border-border bg-card px-3 py-2.5" aria-hidden>
            <div className="h-3 w-2/3 animate-pulse rounded-md bg-surface-selected" />
            <div className="h-3 w-1/2 animate-pulse rounded-md bg-surface-selected" />
          </div>
        ) : null}
      </section>

      {error && <Notice tone="error">{error}</Notice>}
      {status === "error" && <Notice tone="error">The rewrite failed. Revise to try again.</Notice>}
      {refusal && <Notice tone="warning">{refusal}</Notice>}
      {check?.overCap && (
        <Notice tone="warning">
          The rewrite has {check.words} words. The limit for this draft is {check.cap}. Revise it to be shorter.
        </Notice>
      )}
      {check && check.dropped.length > 0 && (
        <Notice tone="warning">The rewrite may have lost something from your draft: {check.dropped.join("; ")}.</Notice>
      )}

      {picking && (
        <DirectiveList
          directives={menu.data?.directives ?? []}
          chosen={directives}
          folder={menu.data?.folder ?? "~/.config/bb-promptsmith/directives"}
          onToggle={(name) => {
            setPicking(false);
            setText(toggleDirective(text, name));
          }}
        />
      )}
      <div className="flex w-full min-w-0 items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 gap-1 px-1.5 text-2xs"
          aria-expanded={picking}
          onClick={() => setPicking(!picking)}
        >
          <Icon name={picking ? "ChevronDown" : "Plus"} className="size-3" />
          Directive
        </Button>
        <Input
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              revise();
            }
          }}
          placeholder="Revise: tell it what to change"
          aria-label="Revise"
          readOnly={!forkId || working}
          ref={feedbackRef}
          autoFocus
          className="h-7 min-w-0 flex-1 text-xs"
        />
        {leftAsIs ? (
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => setRewriteAnyway(true)}>
              Rewrite anyway
            </Button>
            <Button type="button" size="sm" onClick={() => void sendAsIs()}>
              <Icon name="Send" className="size-3.5" />
              Send
            </Button>
          </>
        ) : working ? (
          <Button type="button" variant="outline" size="sm" onClick={stop}>
            <Icon name="Square" className="size-3.5" />
            Stop
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" size="sm" disabled={!usable} onClick={replace}>
              Replace draft
            </Button>
            <Button type="button" size="sm" disabled={!usable} onClick={() => void send()}>
              <Icon name="Send" className="size-3.5" />
              Send
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
