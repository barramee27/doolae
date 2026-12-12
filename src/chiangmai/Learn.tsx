import { useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CircleCheck,
  Lightbulb,
  RotateCcw,
} from "lucide-react";
import { lessonFor, type Lesson } from "./rules";
import type { Preferences } from "./usePrefs";
import "./Learn.css";

interface LearnProps {
  prefs: Preferences;
  update: (patch: Partial<Preferences>) => void;
  level: number | null;
}

function courseLink(raw: unknown) {
  if (typeof raw !== "string") return null;
  try {
    const link = new URL(raw);
    const trusted = link.hostname === "mexty.ai" || link.hostname.endsWith(".mexty.ai");
    return trusted && link.protocol === "https:" && !link.username && !link.password ? link.href : null;
  } catch {
    return null;
  }
}

const course = courseLink(import.meta.env.VITE_MEXTY_COURSE_URL);

// Keep answer order and scoring consistent through a language change.
function translate(lesson: Lesson): Lesson {
  switch (lesson.title) {
    case "Asthma on hazy days":
    case "Protect your lungs on hazy days":
      return {
        title: lesson.title.startsWith("Asthma") ? "ดูแลหอบหืดในวันที่ฝุ่นสูง" : "ดูแลปอดในวันที่ฝุ่นสูง",
        intro: "เมื่อดัชนีคุณภาพอากาศไทยอยู่ในระดับสีส้ม ผู้ที่มีโรคปอดควรเลี่ยงการออกแรงหนักกลางแจ้งและปฏิบัติตามแผนการรักษา",
        question: "ถ้าดัชนีคุณภาพอากาศไทยเป็นสีส้ม คุณจะปรับแผนวิ่งอย่างไร",
        answers: ["วิ่งกลางแจ้งเร็วขึ้น จะได้เสร็จไว", "ออกกำลังกายในอาคารที่อากาศสะอาด"],
        correct: lesson.correct,
        why: "ขณะวิ่งเราจะหายใจแรงขึ้น การเปลี่ยนไปวิ่งในที่อากาศสะอาดหรือเลื่อนไปวันอื่นช่วยลดปริมาณฝุ่นที่สูดเข้าไป",
        tip: "ยิ่งวิ่งเร็วก็ยิ่งหายใจแรง ลองคิดว่าที่ไหนมีอากาศสะอาดกว่า",
      };
    case "Air pollution and your heart":
      return {
        title: "ฝุ่นกับหัวใจของคุณ",
        intro: "ผู้ที่มีโรคหัวใจควรลดการสัมผัสฝุ่นและปฏิบัติตามแผนการรักษา หากรู้สึกผิดปกติให้รีบไปพบแพทย์",
        question: "ถ้าดัชนีคุณภาพอากาศไทยเป็นสีส้ม คุณจะจัดการงานยกของหนักกลางแจ้งอย่างไร",
        answers: ["เลื่อนงานหรือย้ายไปที่อากาศสะอาด", "ยกของต่อโดยไม่หยุดพัก"],
        correct: lesson.correct,
        why: "การเลี่ยงงานหนักกลางแจ้งช่วยลดปริมาณฝุ่นที่สูดเข้าไป",
        tip: "ทางเลือกไหนช่วยลดทั้งการออกแรงและเวลาที่ต้องอยู่ท่ามกลางฝุ่น",
      };
    case "Keep dust out of your home":
      return {
        title: "กันฝุ่นเข้าบ้าน",
        intro: "วันที่ฝุ่นสูง ให้ปิดช่องที่ฝุ่นลอดเข้ามา เลี่ยงกิจกรรมที่ทำให้ฝุ่นฟุ้ง และใช้เครื่องฟอกอากาศถ้ามี",
        question: "วันที่ฝุ่นสูง คุณจะทำให้อากาศในบ้านสะอาดขึ้นได้อย่างไร",
        answers: ["เปิดหน้าต่างทุกบานแล้วกวาดพื้น", "ปิดช่องที่ฝุ่นลอดเข้ามาแล้วเช็ดพื้นด้วยผ้าชุบน้ำหมาด ๆ"],
        correct: lesson.correct,
        why: "การปิดช่องช่วยกันฝุ่นจากภายนอก ส่วนผ้าหมาดช่วยเก็บฝุ่นโดยไม่ทำให้ฟุ้ง",
        tip: "ลองนึกว่าฝุ่นเข้าบ้านทางไหน และทำอะไรแล้วฝุ่นจะฟุ้ง",
      };
    default:
      return {
        title: "อ่านค่าคุณภาพอากาศให้เป็น",
        intro:
          "ดัชนีคุณภาพอากาศไทย (AQI) บอกคุณภาพอากาศโดยรวม ส่วนความเข้มข้นของฝุ่น PM2.5 มีหน่วยเป็นไมโครกรัมต่อลูกบาศก์เมตร (µg/m³)",
        question: "ดัชนีคุณภาพอากาศไทย 49 หมายถึงอะไร",
        answers: ["คุณภาพอากาศดี", "ความเข้มข้นของฝุ่น PM2.5 เท่ากับ 49 µg/m³"],
        correct: lesson.correct,
        why: "ดัชนีคุณภาพอากาศไทย 26–50 อยู่ในระดับดี หากต้องการดูความเข้มข้นของฝุ่น ให้อ่านช่อง PM2.5",
        tip: "ดูชื่อและหน่วยของค่า ดัชนี AQI ไม่มีหน่วย",
      };
  }
}

function followUp(stale: boolean, thai: boolean): Lesson {
  const t = (en: string, th: string) => (thai ? th : en);
  if (stale)
    return {
      title: t("Check the time first", "เช็กเวลาก่อนใช้ข้อมูล"),
      intro: t(
        "The latest reading may be hours old. Check the date, time and station before making plans.",
        "ค่าล่าสุดอาจวัดไว้หลายชั่วโมงแล้ว ตรวจวัน เวลา และสถานีก่อนวางแผน",
      ),
      question: t(
        "Your station last reported yesterday. What can you do?",
        "สถานีรายงานค่าครั้งล่าสุดเมื่อวาน คุณควรทำอย่างไร",
      ),
      answers: [
        t("Check Air4Thai for a newer report", "ตรวจข้อมูลที่ใหม่กว่าใน Air4Thai"),
        t("Treat yesterday’s reading as live", "ใช้ค่าของเมื่อวานเป็นค่าปัจจุบัน"),
      ],
      correct: 0,
      tip: t("Which report tells you when the air was measured?", "ข้อมูลไหนช่วยให้รู้ว่าอากาศถูกวัดเมื่อไร"),
      why: t(
        "Conditions can change. An archived reading describes the time it was recorded.",
        "คุณภาพอากาศเปลี่ยนแปลงได้ ข้อมูลย้อนหลังบอกสภาพอากาศเฉพาะเวลาที่วัด",
      ),
    };
  return {
    title: t("Find a nearby station", "หาสถานีตรวจวัดใกล้คุณ"),
    intro: t(
      "A station measures air at one location. A grey district on the map has no station data.",
      "สถานีตรวจวัดอากาศเฉพาะจุด อำเภอสีเทาบนแผนที่ยังไม่มีข้อมูลสถานี",
    ),
    question: t("A district is grey on the map. What does that mean?", "อำเภอสีเทาบนแผนที่หมายถึงอะไร"),
    answers: [
      t("The PM2.5 concentration is zero", "ความเข้มข้นของ PM2.5 เป็นศูนย์"),
      t("No station reading is available there", "ยังไม่มีข้อมูลจากสถานีในอำเภอนั้น"),
    ],
    correct: 1,
    tip: t(
      "Check the map legend. Grey is outside the five Thai AQI bands.",
      "ดูคำอธิบายแผนที่ สีเทาอยู่นอกระดับคุณภาพอากาศไทยทั้ง 5 สี",
    ),
    why: t(
      "A missing measurement tells us nothing about dust levels. A nearby station can offer context, but conditions may differ.",
      "หากไม่มีค่าที่วัดได้ เรายังสรุประดับฝุ่นไม่ได้ ใช้สถานีใกล้เคียงประกอบการตัดสินใจได้ แต่อากาศแต่ละจุดอาจต่างกัน",
    ),
  };
}

export default function Learn({ prefs, update, level }: LearnProps) {
  const { thai, profile, activity, progress } = prefs;
  const t = (en: string, th: string) => (thai ? th : en);
  const first = lessonFor(profile, level ?? -1, activity);
  const lessonKey = first.title + String(level === null);
  const [choice, setChoice] = useState<{
    lesson: string;
    step: number;
    answer: number;
    right: boolean;
  } | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const selection =
    choice?.lesson === lessonKey && choice.step + Number(choice.right) === progress ? choice : null;
  const step = selection?.step ?? Math.min(progress, 1);
  const lesson = step === 0 ? (thai ? translate(first) : first) : followUp(level === null, thai);
  const done = progress === 2;
  const right = selection?.right === true;
  const showQuestion = !done || right;

  function choose(answer: number) {
    if (right || done) return;
    const correct = lesson.correct === answer;
    setChoice({ lesson: lessonKey, step, answer, right: correct });
    if (correct) update({ progress: step + 1 });
  }

  function advance() {
    setChoice(null);
    if (done) update({ progress: 0 });
    requestAnimationFrame(() => title.current?.focus());
  }

  return (
    <section
      className="da-learn"
      lang={thai ? "th" : "en"}
      aria-label={t("Learn about PM2.5", "เรียนรู้เรื่อง PM2.5")}
    >
      <article className="dl-lesson">
        <div className="dl-label">
          <BookOpen aria-hidden="true" size={20} />
          {t("PM2.5 mini lesson", "บทเรียนสั้นเรื่อง PM2.5")}
        </div>
        <h2 ref={title} tabIndex={-1}>
          {showQuestion ? lesson.title : t("Lesson complete", "เรียนจบแล้ว")}
        </h2>
        <p>
          {showQuestion
            ? lesson.intro
            : t(
                "You answered both questions correctly. You can practise again anytime.",
                "คุณตอบถูกทั้งสองข้อ กลับมาฝึกได้ทุกเมื่อ",
              )}
        </p>
        <div className="dl-progress">
          <span>{t("Questions answered correctly", "จำนวนข้อที่ตอบถูก")}</span>
          <strong>{progress} / 2</strong>
        </div>
        <progress max={2} value={progress} aria-label={t("Quiz progress", "ความคืบหน้าของแบบทดสอบ")} />
      </article>
      <article className="dl-quiz">
        {showQuestion && (
          <>
            <div className="dl-label">{t(`Question ${step + 1} of 2`, `คำถามข้อ ${step + 1} จาก 2`)}</div>
            <h3>{lesson.question}</h3>
            <div className="dl-options">
              {lesson.answers.map((answer, i) => {
                const chosen = selection?.answer === i;
                return (
                  <button
                    key={answer}
                    type="button"
                    aria-pressed={chosen}
                    aria-disabled={right}
                    className={chosen ? (right ? "dl-correct" : "dl-retry") : ""}
                    onClick={() => choose(i)}
                  >
                    <span aria-hidden="true">
                      {chosen && right ? <Check size={18} /> : (thai ? ["ก", "ข"] : ["A", "B"])[i]}
                    </span>
                    {answer}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <div role="status" aria-live="polite" aria-atomic="true">
          {(selection || done) && (
            <div className={right || done ? "dl-feedback" : "dl-feedback dl-hint"}>
              <strong>
                {right || done ? (
                  <CircleCheck aria-hidden="true" size={20} />
                ) : (
                  <Lightbulb aria-hidden="true" size={20} />
                )}
                {done
                  ? t("Both answers correct", "ตอบถูกทั้งสองข้อ")
                  : right
                    ? t("Correct", "ตอบถูกแล้ว")
                    : t("Try again", "ลองตอบอีกครั้ง")}
              </strong>
              {selection && <p>{right ? lesson.why : lesson.tip}</p>}
            </div>
          )}
        </div>
        {(right || done) && (
          <button className="dl-next" type="button" onClick={advance}>
            {done ? t("Practise again", "ฝึกอีกครั้ง") : t("Next question", "คำถามถัดไป")}
            {done ? (
              <RotateCcw size={19} aria-hidden="true" />
            ) : (
              <ArrowRight size={19} aria-hidden="true" />
            )}
          </button>
        )}
      </article>
      <aside className="dl-course">
        {course ? (
          <a href={course} target="_blank" rel="noreferrer noopener">
            {t("Open the PM2.5 course on MEXTY.ai", "เปิดคอร์ส PM2.5 บน MEXTY.ai")}
            <ArrowUpRight aria-hidden="true" size={20} />
          </a>
        ) : (
          <p>
            {t(
              "This quiz works offline. The MEXTY.ai course is not connected.",
              "แบบทดสอบนี้ทำได้แบบออฟไลน์ ยังไม่ได้เชื่อมคอร์ส MEXTY.ai",
            )}
          </p>
        )}
      </aside>
    </section>
  );
}
