import { api } from "../api";
import { useAction, useSession } from "../api/hooks";
import type { TalentProfile } from "../api/types";
import { t, trackLabel, useLang } from "../i18n";
import { Field, Input, Select } from "../components/form";
import { useToast } from "../components/ui";
import { CitySelect, PhotoPicker } from "../onboarding/fields";
import { TRACKS } from "../onboarding/options";
import { Section, SaveBar, useDraft } from "./profile/kit";
import { HackathonHistory } from "./profile/Activity";
import { AccountCard } from "./profile/Account";

/* #/app/profile: what the organizers and the jury need to know about a participant, their hackathons and the
   account. Only these fields are saved; everything else an old profile holds stays in the database as it was. */

export function ProfileTab() {
  useLang();
  const user = useSession();
  if (!user || user.kind === "admin") return null;
  return (
    <div className="mx-auto max-w-[860px]">
      <h1 className="text-[clamp(32px,4vw,48px)]">{t("profile.page.title")}</h1>
      <div className="mt-7 grid gap-6">
        {user.kind === "talent" ? <Talent key={user.id} u={user} /> : <AccountCard user={user} />}
      </div>
    </div>
  );
}

const pick = (u: TalentProfile) => ({ name: u.name, photo: u.photo, cat: u.cat, city: u.city, age: u.age ? String(u.age) : "", school: u.education?.institution ?? "", github: u.github, portfolio: u.portfolio, contact: u.contact });

function Talent({ u }: { u: TalentProfile }) {
  const toast = useToast();
  const { draft, set, dirty, reset } = useDraft(pick(u));
  const save = useAction(api.users.updateMe);
  async function onSave() {
    const { school, age, ...d } = draft, n = Number.parseInt(age, 10);
    const next = await save.run({
      ...d, name: d.name.trim(), city: d.city.trim(), github: d.github.trim(), portfolio: d.portfolio.trim(), contact: d.contact.trim(),
      age: Number.isFinite(n) ? Math.max(10, Math.min(99, n)) : null,
      education: { ...u.education, institution: school.trim() },
    });
    if (next && next.kind === "talent") {
      reset(pick(next));
      toast(t("profile.save.saved"));
    }
  }
  return (
    <>
      <HackathonHistory u={u} />
      <Section id="about" title={t("profile.sec.about")}>
        <div className="grid gap-5">
          <PhotoPicker value={draft.photo} onChange={set("photo")} name={draft.name} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("profile.field.name")}>
              <Input required value={draft.name} onChange={(e) => set("name")(e.target.value)} maxLength={80} autoComplete="name" />
            </Field>
            <Field label={t("profile.field.track")}>
              <Select value={draft.cat} onChange={(e) => set("cat")(e.target.value)} options={[...(TRACKS.includes(draft.cat) ? [] : [{ value: draft.cat, label: draft.cat || "—" }]), ...TRACKS.map((c) => ({ value: c, label: trackLabel(c) }))]} />
            </Field>
            <div className="grid content-start gap-1.5">
              <span className="text-[13px] font-medium text-mist">{t("profile.field.city")}</span>
              <CitySelect value={draft.city} onChange={set("city")} />
            </div>
            <Field label={t("profile.field.age")}>
              <Input inputMode="numeric" value={draft.age} onChange={(e) => set("age")(e.target.value.replace(/\D/g, "").slice(0, 2))} />
            </Field>
            <Field label={t("profile.field.institution")}>
              <Input value={draft.school} onChange={(e) => set("school")(e.target.value)} maxLength={120} />
            </Field>
            <Field label={t("profile.field.telegram")}>
              <Input value={draft.contact} onChange={(e) => set("contact")(e.target.value)} placeholder="@username" maxLength={80} />
            </Field>
            <Field label={t("profile.field.github")}>
              <Input value={draft.github} onChange={(e) => set("github")(e.target.value)} placeholder="github.com/username" maxLength={200} />
            </Field>
            <Field label={t("profile.field.portfolio")}>
              <Input value={draft.portfolio} onChange={(e) => set("portfolio")(e.target.value)} placeholder="behance.net/username" maxLength={200} />
            </Field>
          </div>
        </div>
      </Section>
      <AccountCard user={u} />
      <SaveBar show={dirty} pending={save.pending} error={save.error} onSave={onSave} onDiscard={() => reset()} />
      {dirty && <div className="h-24" aria-hidden />}
    </>
  );
}
