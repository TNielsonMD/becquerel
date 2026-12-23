"use client";

import { useState } from "react";
import { ArrowDown, ArrowUpRight, BookOpen, Bookmark, BookmarkCheck, ChevronRight, Lightbulb, MessagesSquare, Search } from "lucide-react";
import { examples } from "./cases";
import type { Example, Reading } from "./case-model";
import { BecqiChat } from "./BecqiChat";
import { CountUp } from "./CountUp";
import { Reveal } from "./Reveal";
import c from "./learn.module.css";

const catalog = examples.flatMap(item => item.articles.map(entry => ({...entry, topic: item.topic})));

type Collection = { saved: string[]; toggle: (id: string) => void };

function Save({ id, name, shelf }: { id: string; name: string; shelf: Collection }) {
  const stored = shelf.saved.includes(id);
  return <button className={c.save} onClick={() => shelf.toggle(id)} aria-pressed={stored}
    aria-label={(stored ? "Remove from demo Library, " : "Save to demo Library, ") + name}
    title={stored ? "Remove from Library" : "Save to Library"}>
    {stored ? <BookmarkCheck/> : <Bookmark/>}<span>{stored ? "Saved" : "Save"}</span>
  </button>;
}

function Article({ entry, shelf }: { entry: Reading; shelf: Collection }) {
  return <div className={c.article}>
    <a href={"https://doi.org/" + entry.doi} target="_blank" rel="noopener noreferrer">
      <small>RadioGraphics <span>·</span> {entry.year}</small>
      <span>{entry.title}{"\u00a0"}<ArrowUpRight aria-hidden="true" size={14}/></span>
    </a>
    <Save id={entry.doi} name={entry.title} shelf={shelf} />
  </div>;
}

function Conversation({ item, shelf, answer }: { item: Example; shelf: Collection; answer?: string }) {
  return <section className={c.section} id="becqi" aria-labelledby="ask-title">
    <Reveal className={c.copy}>
      <p className={c.label}><MessagesSquare/> Ask Becqi</p>
      <h2 id="ask-title">Ask about the case in front of you.</h2>
      <p>Becqi already has your findings, impression, and review in context. Ask about a finding, try different wording, or look up a paper.</p>
      <a href="#learn" className={c.next}>Explore {item.topic} in Learn <ArrowDown size={15}/></a>
    </Reveal>
    <BecqiChat key={item.exam + (answer ?? "")} item={item} answer={answer}
      articles={item.articles.map(entry => <Article key={entry.doi} entry={entry} shelf={shelf}/>)}/>
  </section>;
}

function Topic({ item, shelf }: { item: Example; shelf: Collection }) {
  return <div className={c.topic}>
    <header><h3>{item.topic}</h3><Save id={item.topic} name={item.topic} shelf={shelf}/></header>
    <h4><Lightbulb/> Board pearl</h4>
    <p>{item.pearl}</p>
    <details>
      <summary>Common associations <ChevronRight/></summary>
      <ul>{item.associations.map(association => <li key={association}>{association}</li>)}</ul>
    </details>
  </div>;
}

function Study({ item, shelf }: { item: Example; shelf: Collection }) {
  const [library, setLibrary] = useState(false);
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const papers = catalog.filter(a => shelf.saved.includes(a.doi) &&
    [a.title, a.topic, "RadioGraphics", String(a.year)].some(v => v.toLowerCase().includes(q)));
  const topics = examples.filter(a => shelf.saved.includes(a.topic) && a.topic.toLowerCase().includes(q));
  return <section className={c.section} id="learn" aria-labelledby="learn-title">
    <Reveal className={c.copy}>
      <p className={c.label}><BookOpen/> Learn &amp; Library</p>
      <h2 id="learn-title">Keep the lesson from each case.</h2>
      <p>Full Review connects findings to board pearls, common associations, and suggested reading. Save a topic or paper to your Library and find it again after your shift.</p>
      <div className={c.stat}>
        <CountUp to={1102} duration={1.5 / 0.85}/>
        <span>RadioGraphics articles indexed<br/>across 15 subject areas</span>
      </div>
      <p className={c.note}>The demo includes a selection of papers. Saved items stay here until you reload.</p>
    </Reveal>
    <Reveal className={c.learning} delay={70}>
      <div className={c.switch} role="group" aria-label="Learning workspace">
        <button aria-pressed={!library} onClick={() => setLibrary(false)}><BookOpen/> Learn</button>
        <button aria-pressed={library} onClick={() => { setSearch(""); setLibrary(true); }}><Bookmark/> Library <span aria-live="polite">{shelf.saved.length}</span></button>
        <a href="#sample">{item.exam} <ArrowUpRight size={14}/></a>
      </div>
      {library ? <div key="library" className={c.shelf}>
        {shelf.saved.length > 0 && <label className={c.search}><Search/>
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by topic, title, source or year" aria-label="Search saved items"/>
        </label>}
        {topics.map(entry => <Topic key={entry.topic} item={entry} shelf={shelf}/>)}
        {papers.map(entry => <Article key={entry.doi} entry={entry} shelf={shelf}/>)}
        {!papers.length && !topics.length && <div className={c.empty}>
          <Bookmark size={24}/>
          <h3>{shelf.saved.length ? "No matching items" : "Save something for later"}</h3>
          <button onClick={() => shelf.saved.length ? setSearch("") : setLibrary(false)}>
            {shelf.saved.length ? "Clear search" : "Browse the case in Learn"} <ChevronRight size={15}/>
          </button>
        </div>}
      </div> : <div key={item.exam} className={c.shelf}>
        <Topic item={item} shelf={shelf}/>
        <h4>Suggested reading</h4>
        {item.articles.map(entry => <Article key={entry.doi} entry={entry} shelf={shelf}/>)}
      </div>}
    </Reveal>
  </section>;
}

export function CaseLearning({ item, answer }: { item: Example; answer?: string }) {
  const [saved, update] = useState<string[]>([]);
  const shelf = { saved, toggle(id: string) {
    update(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id]);
  }};
  return <div className={c.story}>
    <Conversation answer={answer} item={item} shelf={shelf}/>
    <Study item={item} shelf={shelf}/>
  </div>;
}
