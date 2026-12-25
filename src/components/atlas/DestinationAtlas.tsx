import Image from "next/image";
import { useState } from "react";
import { atlasLeaves } from "./leaves";

export function DestinationAtlas({ onChoose }: { onChoose: (name: string) => void }) {
  const [index, setIndex] = useState(0);
  const leaf = atlasLeaves[index];
  return (
    <section id="atlas" className="atlas" aria-label="Rejseatlas">
      <div className="atlas-kicker"><span>Rejseatlas / Destinationer</span><span>Fly + hotel</span></div>
      <div className="atlas-spread">
        <figure className="atlas-image"><Image src={`/atlas/${leaf.slug}.svg`} alt={leaf.plate} fill priority sizes="(max-width: 700px) 100vw, 55vw" /></figure>
        <div className="atlas-sheet" aria-live="polite">
          <span className="travel-eyebrow">BLAD 0{index + 1} / {String(atlasLeaves.length).padStart(2, "0")} · {leaf.region}</span>
          <h2>{leaf.title}</h2><p>{leaf.words}</p>
          <button type="button" className="atlas-choose" onClick={() => onChoose(leaf.title)}>Vælg {leaf.title}<span aria-hidden="true"> ↘</span></button>
        </div>
      </div>
      <div className="atlas-index" role="group" aria-label="Bladr i rejseatlaset">
        {atlasLeaves.map((entry, i) => <button key={entry.id} type="button" aria-label={`Blad ${i + 1}: ${entry.title}`} aria-pressed={i === index} onClick={() => setIndex(i)}><span>{String(i + 1).padStart(2, "0")}</span>{entry.title}</button>)}
      </div>
    </section>
  );
}
