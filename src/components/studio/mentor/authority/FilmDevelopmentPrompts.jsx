import React from 'react';

const developmentTopics = [
  {
    label: 'Story',
    prompt: 'Help me develop the premise, theme, and stakes from the direction we have established. Give me options for the next unresolved story question.',
  },
  {
    label: 'Characters',
    prompt: 'Help me develop character goals, conflicts, and arcs from the story we have established. Give me options for one character decision we still need to make.',
  },
  {
    label: 'Plot',
    prompt: 'Review the plot we have established. Help me connect the turning points and identify the next unresolved beat.',
  },
  {
    label: 'Scene organisation',
    prompt: 'Review the scenes and plot we have established. Suggest an order and explain where a scene may be missing or repeating a beat.',
  },
  {
    label: 'Script',
    prompt: 'Help me turn an established scene into a screenplay draft. Use the character and plot decisions we have already made. Ask me which scene to start with if the focus is unclear.',
  },
  {
    label: 'Review and next step',
    prompt: 'Summarise the creative decisions I have explicitly made, list the choices still open, and suggest what to tackle next. Ask me to confirm any decision that is unclear.',
  },
];

export default function FilmDevelopmentPrompts({ disabled, onChoose }) {
  return (
    <section aria-label="Film development">
      <h3>Develop your film with Movie Mentor</h3>
      <p>Choose a topic to start an editable message. Your film’s conversation stays together as you move between topics.</p>
      {developmentTopics.map(({ label, prompt }) => (
        <button key={label} type="button" disabled={disabled} onClick={() => onChoose(prompt)}>
          {label}
        </button>
      ))}
    </section>
  );
}
