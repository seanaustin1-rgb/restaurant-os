import Link from "next/link";
import { notFound } from "next/navigation";
import { TeamAccessDenied } from "@/lib/team/access";
import { listMyTeamTenants } from "@/lib/team/tenants";
import { readTeamLesson } from "@/lib/team/feed";
import { myLessonState } from "@/lib/team/training-completion";
import { TeamPlayer } from "../../player";
import {LessonContent} from "../../training/lesson-content";
export const dynamic = "force-dynamic";
export default async function LessonPage({ params, searchParams }: { params: { lessonId: string }; searchParams: { restaurantId?: string } }) {
  let restaurantId = searchParams.restaurantId;
  let lesson;
  if (restaurantId) {
    lesson = await readTeamLesson(restaurantId, params.lessonId).catch((error: unknown) => { if (error instanceof TeamAccessDenied) notFound(); throw error; });
  } else {
    // A bare stable link resolves only among positively authorized tenants.
    for (const tenant of await listMyTeamTenants()) {
      const candidate = await readTeamLesson(tenant.id, params.lessonId);
      if (candidate) { restaurantId = tenant.id; lesson = candidate; break; }
    }
  }
  if (!lesson || !restaurantId) notFound();
  const mine = await myLessonState(restaurantId, lesson);
  return <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
    <Link className="inline-flex min-h-11 items-center text-sm text-copper-soft" href={`/team?restaurantId=${encodeURIComponent(restaurantId)}`}>← Team Hub</Link>
    <header><p className="text-xs uppercase tracking-widest text-copper-soft">{lesson.category}{lesson.managersOnly ? " · Managers only" : ""}</p><h1 className="mt-2 font-display text-3xl">{lesson.title}</h1>{mine.complete && <p className="mt-2 text-sm text-copper-soft">✓ You finished this lesson</p>}</header>
    {lesson.mediaAsset && <div className="h-[65dvh] min-h-[360px] overflow-hidden rounded-xl border border-line">
      <TeamPlayer restaurantId={restaurantId} lessonId={lesson.id} title={lesson.title} version={lesson.version} />
    </div>}
    {lesson.mediaAsset && !lesson.mediaAsset.hasCaptions && <p className="text-xs text-muted">Captions are not available yet. The written takeaway is below.</p>}
    <LessonContent key={[lesson.version, ...(lesson.quizQuestions ?? []).map(q => q.id)].join()} restaurantId={restaurantId} id={lesson.id} version={lesson.version} body={lesson.body??null} questions={lesson.quizQuestions??[]} passMark={lesson.passMark??80} alreadyRead={mine.read} passedScore={mine.quizScore}/>
    <section className="rounded-lg border border-line bg-surface p-5"><h2 className="font-display text-xl">Your takeaway</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{lesson.takeaway}</p></section>
    <div className="flex flex-wrap gap-2">{lesson.tags.map(tag => <Link key={tag} className="min-h-11 rounded-full border border-line px-3 py-3 text-xs text-copper-soft" href={`/team?restaurantId=${encodeURIComponent(restaurantId)}&tag=${encodeURIComponent(tag)}`}>#{tag}</Link>)}</div>
  </main>;
}
