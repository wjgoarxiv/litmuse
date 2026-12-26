# `lit now`: where this session stands and what the user has to do

The user looked away. In ten seconds they want to know where this session is and whether anything waits for them.

Read-only. Start, write, approve, pause, push and end nothing. The question answers no approval that is still open, and it
is no reason to stop: when work was running, go on with it after the answer, in the same turn.

Take the facts from this conversation, the ticked rows of the plan that is running, helpers and background commands still
at work, and steps that wait for approval. Look at what is cheap to look at instead of remembering it: at most two quick
read-only checks. Speak about this session only. If it has done nothing yet, say so in one line, name `lit now detail`
for the other sessions, and leave the parts below out.

## The answer: five parts, about 25 lines at most, in the user's language

1. One bold sentence: where it stands.
2. A plain-text block, one line per stage: its name, a bar of ten cells, its state (done, now, waits for you, not
   started), and `<<<` at the current one. Fill a bar only from something counted, such as ticked rows or passed checks.
   Without a count, write the state and no bar.
3. What is happening now, in one to three short sentences. Trouble comes first, said plainly.
4. **What you do now**: the exact words to type, the one decision, or "nothing, you can wait". At most two choices, and
   say which one you would pick.
5. Time left, only when it was measured or a tool reports it. Otherwise say what it waits for.

When they asked one thing ("내가 뭐하면 돼?", "ETA?"), lead with that part. With a single stage, part 2 may go.

## Examples

**사진 정리는 거의 끝났고, 지금 빠진 사진이 없는지 보고 있어요.**

```
사진 모으기   ██████████  끝
날짜별 정리   ██████████  끝
빠진 것 확인  ███████░░░  지금 (폴더 10개 중 7개)  <<<
원본 지우기               당신을 기다림
```

날짜가 없는 사진이 몇 장 있어서 따로 모아 두었어요. 나머지 폴더 세 개를 보고 있습니다.

**지금 할 일:** 없어요, 기다리면 됩니다. 확인이 끝나면 원본을 지워도 되는지 물어볼게요.

남은 시간은 재 보지 않았어요. 폴더 세 개가 끝나기를 기다립니다.

---

**The new sign-up page works, and it waits for one decision from you.**

```
Build the page     ██████████  done
Check it           ██████████  done
Your decision                  waits for you  <<<
Put it online                  not started
```

The old page still has a phone number field. The new one leaves it out, and I could not tell whether you need it.

**What you do now:** type `leave it out` or `keep the phone field`. I would leave it out; nothing reads it today.

Nothing is running. It waits for your answer.

## Traps

- A percent or a time nobody measured.
- Taking the question for a new task and leaving the running work behind.
- Leaving out part 4. "Nothing, you can wait" is an answer the user needs to read.
- File paths, commit ids, test counts or internal names, unless the user has to type them.
- Calling something done because it was said to be done. Say what was checked and what was not.
