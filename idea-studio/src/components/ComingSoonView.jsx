import React from 'react';
import { ArrowLeft, Compass, BookOpen, Music } from 'lucide-react';

const VIEWS = {
  references: {
    icon: Compass,
    badge: 'Planned Next',
    title: 'Reference Hub & Pose / Animation Helper',
    description:
      'A built-in visual library of basic 3D/2D primitives, character proportions, and poseable animation skeletons (walk, run, jump, slash, idle) that you can drop straight onto your canvas as trace guides.',
    items: [
      'Basic object & silhouette library (props, weapons, architecture, anatomy blocks)',
      'Poseable stick-figure & joint skeleton helper for drawing action frames',
      'Onion-skin frame stepper to rough out short 2D animations',
      'Tip: You can already try 4 starter trace guides + upload custom reference images in the left Tool Dock!',
    ],
  },
  notes: {
    icon: BookOpen,
    badge: 'Phase 2',
    title: 'Story, Mechanics & Task Notebook',
    description:
      'Write down lore, game mechanics, and turn ideas into organized tasks — saved as plain Markdown & JSON in vault/notes/ and vault/tasks/ so Antigravity can read and add organized items straight from your prompts.',
    items: [
      'Categorized notebooks: Story, Mechanics, World, Art, and General',
      'Task board (Backlog, To Do, In Progress, Done) linked to your sketches',
      'Direct Antigravity sync: ask in chat to organize ideas or generate task lists',
    ],
  },
  audio: {
    icon: Music,
    badge: 'Phase 3',
    title: 'Sound Effects & Music Vault',
    description:
      'A stress-free place to collect, tag, and organize free sound effects & music tracks for your games — plus a simple browser-based audio trimmer, fader, and pitch shifter.',
    items: [
      'Organize SFX & soundtracks by tag (Combat, UI, Ambient, Footsteps, Boss)',
      'Track free asset sources & licenses (Freesound, Kenney, OpenGameArt)',
      'Lightweight Web Audio editor: trim, fade in/out, pitch shift, and export .wav',
    ],
  },
};

export default function ComingSoonView({ tab, onBack }) {
  const info = VIEWS[tab] || VIEWS.references;
  const Icon = info.icon;

  return (
    <div className="coming-soon-wrap">
      <div className="coming-soon-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="brand-mark" style={{ width: 38, height: 38 }}>
            <Icon size={20} />
          </div>
          <div>
            <span className="badge badge-brass">{info.badge}</span>
            <h2 style={{ marginTop: 4 }}>{info.title}</h2>
          </div>
        </div>

        <p>{info.description}</p>

        <ul className="roadmap-list">
          {info.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>

        <div style={{ marginTop: 8 }}>
          <button type="button" className="btn btn-primary" onClick={onBack}>
            <ArrowLeft size={14} />
            Back to Sketch Studio
          </button>
        </div>
      </div>
    </div>
  );
}
