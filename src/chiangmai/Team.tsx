import { ArrowRight } from "lucide-react";

export default function Team({ thai }: { thai: boolean }) {
  return (
    <main className="da-team">
      <div className="da-team-stage">
        <img
          src={`${import.meta.env.BASE_URL}hugcoeur.png`}
          alt="A heart in the colours of Thailand and France"
        />
        <div>
          <p className="da-team-event">Team 8 · Grok Bot Hackathon · Chiang Mai 2026</p>
          <h1>HUGCOEUR</h1>
          <p lang="th" className="da-team-name">
            ทีมฮักเกอร์
          </p>
          <p className="da-team-product">
            Doolae <span>· ดูแล</span>
          </p>
          <p>
            {thai
              ? "ผู้ช่วย AI ที่ช่วยให้ครอบครัวดูแลกันในวันที่ฝุ่นสูง"
              : "A family AI assistant for days when the air turns unhealthy."}
          </p>
          <a href="#home" className="da-primary">
            {thai ? "เปิดเดโม" : "Open demo"}
            <ArrowRight size={20} />
          </a>
        </div>
      </div>
    </main>
  );
}
