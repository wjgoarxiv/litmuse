// `litmuse why "<prompt>"`: which route a prompt takes and why, read from the same router and skill matcher the prompt
// hook uses. No model call and no state write; the prompt is shown blanked of control characters, 80 characters at most.
import { ROUTE_INTENTS, detectRoute } from '../plugin/hooks/lib/routes.mjs';
import { inertless, matchedSkills, parseSkillHatch, setAsideDeliverables } from '../plugin/hooks/lib/skill-plan.mjs';
import { isStatusQuestion, statusRoute } from '../plugin/hooks/lib/status-question.mjs';
import { firedRules } from '../plugin/hooks/lib/suggest.mjs';

const SHOWN = 80;

function ruleOf(hit, hatch) {
  if (hatch) return `\`lit +skill\` names the plan by hand (${hatch.skills.join(', ')})`;
  if (hit.bare) return 'a bare `lit`: resume or continue the active route';
  if (hit.resume) return '`lit continue` / `lit resume`: the active route goes on';
  if (hit.restart) return '`lit new` / `lit restart`: start over';
  if (hit.keyword) return `the word \`${hit.keyword}\` after \`lit\` picks ${hit.route}`;
  if (hit.named) return `the skill is called by its name${hit.trailing ? ', and `lit` at the end sends its instructions' : ': the banner and the card light, and LitMuse sends no text of its own'}`;
  if (hit.trailing) return `\`lit\` at the end: the words before it are the task, default route ${hit.route}`;
  return `\`lit\` with a task and no route word: the default route ${hit.route}`;
}

/** The answer as lines, or null for an empty prompt. */
export function whyLines(prompt) {
  const text = String(prompt ?? '');
  if (!text.trim()) return null;
  const shown = text.replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, SHOWN);
  if (statusRoute(text)) return [`prompt: ${shown}`, 'route: lit-adhd (the `lit now` answer)', 'rule: `lit now` or one of its other names, alone or with only a language, a form, a detail word or such a question after it: a read-only answer that changes nothing', 'runner-up: none', 'skill plan: none'];
  if (isStatusQuestion(text)) return [`prompt: ${shown}`, 'route: none (no `lit` word)', 'rule: the whole prompt is a status question: it gets the answer of `lit now`, with no banner', 'runner-up: none', 'skill plan: none'];
  const hatch = parseSkillHatch(text);
  const hit = detectRoute(hatch ? hatch.rest : text);
  if (!hit) {
    const fired = firedRules(text);
    return [`prompt: ${shown}`, 'route: none (no `lit` word)', `rule: a prompt without \`lit\` starts no workflow; suggestion rules that fire: ${fired.join(', ') || 'none'} (only an installed extension is offered)`, 'runner-up: none', 'skill plan: none'];
  }
  if (hit.named) return [`prompt: ${shown}`, `route: ${hit.route}`, `rule: ${ruleOf(hit, hatch)}`, 'runner-up: none', 'skill plan: none'];
  const task = typeof hit.task === 'string' ? hit.task : '';
  const companions = hatch ? hatch.skills : matchedSkills(task, ROUTE_INTENTS);
  const plan = [hit.route, ...companions.filter((id) => id !== hit.route)];
  const aside = setAsideDeliverables(inertless(task)).aside;
  return [
    `prompt: ${shown}`,
    `route: ${hit.route}`,
    `rule: ${ruleOf(hit, hatch)}`,
    `runner-up: ${plan[1] ?? 'none'}`,
    `skill plan: ${plan.join(' + ')} (before checking what is installed)`,
    ...(aside.length ? [`set aside: ${aside.map((a) => a.replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, SHOWN)).join('; ')}`] : []),
  ];
}
