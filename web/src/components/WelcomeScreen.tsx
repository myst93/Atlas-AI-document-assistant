import { ArrowUp, BookOpen, FileText, Search, Sparkles } from "lucide-react";

const PROMPTS = [
  {
    icon: Search,
    title: "Explore a document",
    prompt: "What are the key ideas in my documents?",
    tint: "violet",
  },
  {
    icon: FileText,
    title: "Find a specific detail",
    prompt: "Which dates and deadlines appear in my documents?",
    tint: "blue",
  },
  {
    icon: BookOpen,
    title: "Summarize for me",
    prompt: "Summarize the most important findings in the project report.",
    tint: "amber",
  },
];

type WelcomeScreenProps = {
  onChoosePrompt: (prompt: string) => void;
};

export function WelcomeScreen({ onChoosePrompt }: WelcomeScreenProps) {
  return (
    <section className="welcome">
      <div className="welcome-orb">
        <Sparkles size={22} />
      </div>
      <div className="eyebrow">
        <span className="eyebrow-dot" /> YOUR AI KNOWLEDGE ASSISTANT
      </div>
      <h1>
        Ask your documents.
        <br />
        <span>Check the sources.</span>
      </h1>
      <p className="welcome-description">
        Ask a question here, or open Search lab to compare keyword and semantic matches before generating
        an answer.
      </p>
      <div className="suggestion-grid">
        {PROMPTS.map(({ icon: Icon, title, prompt, tint }) => (
          <button className="suggestion-card" key={title} onClick={() => onChoosePrompt(prompt)}>
            <span className={`suggestion-icon ${tint}`}>
              <Icon size={17} />
            </span>
            <span className="suggestion-title">{title}</span>
            <span className="suggestion-prompt">{prompt}</span>
            <ArrowUp size={15} className="suggestion-arrow" />
          </button>
        ))}
      </div>
      <div className="welcome-footnote">
        <span className="footnote-line" />
        <span>Grounded in your knowledge base</span>
        <span className="footnote-line" />
      </div>
    </section>
  );
}
