import { useEffect, useRef, useState } from "react";
import { useStore } from "../store/store";

const SUGGESTIONS = [
  "Summarise my portfolio's diversification",
  "Which sectors am I most concentrated in?",
  "What is STCG vs LTCG tax on equities?",
  "Explain my biggest gainer and loser",
  "What does my health score mean?",
  "How does SIP work and should I consider it?",
  "What is PE ratio and why does it matter?",
  "Compare index funds vs direct stock investing",
];

export default function AIChat() {
  const { chatHistory, sendChat, loading } = useStore();
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, loading]);

  const submit = () => {
    const q = input.trim();
    if (!q || loading) return;
    sendChat(q);
    setInput("");
  };

  return (
    <div className="flex flex-col h-[calc(100vh-10rem)] select-none animate-in fade-in duration-300">
      {/* Header */}
      <div className="mb-6 border-b border-nordic-border pb-4">
        <h2 className="text-nordic-primary text-2xl font-bold tracking-tight">AI Assistant</h2>
        <p className="text-nordic-tertiary text-xs font-mono uppercase mt-1">
          Grounded on your holdings snapshot • Powered by Google Gemini
        </p>
      </div>

      {/* Messages Canvas */}
      <div className="flex-grow bg-nordic-panel border border-nordic-border rounded-2xl p-6 overflow-y-auto space-y-6 shadow-2xl relative">
        <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
        
        {chatHistory.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#dfc39a] to-[#f8e8d0] flex items-center justify-center shadow-lg shadow-[#dfc39a]/10 mb-4">
              <span className="text-[#07080a] text-base font-bold">✦</span>
            </div>
            <p className="text-nordic-secondary text-sm font-light mb-6">Ask anything — portfolio analysis, tax planning, market concepts, or general financial education.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-xl font-mono">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => sendChat(s)}
                  className="text-left text-[10px] uppercase tracking-wider text-nordic-secondary bg-nordic-bg border border-nordic-border rounded-xl px-4 py-3 hover:border-nordic-accent hover:text-nordic-accent transition-all duration-200 cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {chatHistory.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className="max-w-[75%] rounded-2xl px-5 py-3.5 text-sm leading-relaxed bg-nordic-panel border border-nordic-border text-nordic-primary"
            >
              {m.content}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-nordic-bg/60 border border-nordic-border text-nordic-secondary rounded-2xl px-5 py-3.5 text-xs font-mono uppercase tracking-widest">
              <span className="animate-pulse">Analyzing portfolio metrics…</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input Canvas bar */}
      <div className="mt-4 flex gap-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Query your holdings, sectors, tax losses, risk metrics..."
          className="flex-grow bg-nordic-bg border border-nordic-border rounded-xl px-5 py-3.5 text-sm text-nordic-primary placeholder-nordic-tertiary focus:outline-none focus:border-nordic-accent/50 transition-all font-mono"
        />
        <button
          onClick={submit}
          disabled={loading || !input.trim()}
          className="bg-nordic-accent text-[#07080a] font-bold px-6 py-3.5 rounded-xl text-xs uppercase tracking-wider hover:bg-[#ebd5b9] disabled:opacity-40 transition-all cursor-pointer font-mono shadow-lg shadow-nordic-accent/5"
        >
          Send
        </button>
      </div>
    </div>
  );
}
