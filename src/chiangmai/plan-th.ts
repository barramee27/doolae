const messages: Readonly<Record<string, string>> = {
  "Reading unavailable": "ไม่มีข้อมูลคุณภาพอากาศ",
  "Check Air4Thai for the latest reading before heading out.": "ตรวจค่าล่าสุดใน Air4Thai ก่อนออกจากบ้าน",
  "Seek medical advice if you notice unusual symptoms.": "ปรึกษาแพทย์หากมีอาการผิดปกติ",
  "Avoid outdoor activities": "งดกิจกรรมกลางแจ้ง",
  "Stay indoors where the air is clean. If you must go out, wear a well-fitting mask that filters PM2.5.":
    "อยู่ในอาคารที่อากาศสะอาด หากจำเป็นต้องออกไปข้างนอก ให้สวมหน้ากากกรอง PM2.5 ให้กระชับกับใบหน้า",
  "Move your run indoors": "เปลี่ยนไปวิ่งในอาคาร",
  "Avoid heavy work outdoors": "หลีกเลี่ยงงานหนักกลางแจ้ง",
  "Postpone nonessential trips": "เลื่อนการเดินทางที่ไม่จำเป็น",
  "Shorten your outdoor run": "ลดเวลาวิ่งกลางแจ้ง",
  "Limit heavy work outdoors": "ลดการทำงานหนักกลางแจ้ง",
  "Spend less time outdoors": "ลดเวลาที่อยู่กลางแจ้ง",
  "Exercise where the indoor air is clean. If you need to go out, wear a well-fitting PM2.5 mask.":
    "ออกกำลังกายในอาคารที่อากาศสะอาด หากต้องออกไปข้างนอก ให้สวมหน้ากากกรอง PM2.5 ให้กระชับกับใบหน้า",
  "Avoid hard runs outdoors. If possible, choose a place with clean indoor air.":
    "หลีกเลี่ยงการวิ่งหนักกลางแจ้ง ถ้าเป็นไปได้ให้เลือกวิ่งในอาคารที่อากาศสะอาด",
  "If you need to go out, wear a well-fitting mask that filters PM2.5. Take breaks where the air is clean.":
    "หากต้องออกไปข้างนอก ให้สวมหน้ากากกรอง PM2.5 ให้กระชับกับใบหน้า และพักเป็นระยะในที่ที่อากาศสะอาด",
  "Keep hard outdoor runs short": "หากวิ่งหนักกลางแจ้ง ให้วิ่งช่วงสั้น ๆ",
  "Take it easy on the way": "อย่าออกแรงมากระหว่างเดินทาง",
  "Wear a mask that filters PM2.5 when you go outside. Avoid strenuous activity.":
    "สวมหน้ากากกรอง PM2.5 เมื่อออกไปข้างนอก และหลีกเลี่ยงกิจกรรมที่ต้องออกแรงมาก",
  "Stay away from heavy traffic and take breaks where the air is clean.":
    "หลีกเลี่ยงบริเวณที่มีรถหนาแน่น และพักเป็นระยะในที่ที่อากาศสะอาด",
  "Run indoors if dust affects you": "หากฝุ่นทำให้มีอาการ ให้วิ่งในอาคาร",
  "Watch for symptoms at work": "สังเกตอาการขณะทำงาน",
  "Watch for symptoms as you travel": "สังเกตอาการระหว่างเดินทาง",
  "Run as usual if you feel well": "หากรู้สึกสบายดี วิ่งได้ตามปกติ",
  "Work outdoors as usual": "ทำงานกลางแจ้งได้ตามปกติ",
  "Travel as usual": "เดินทางได้ตามปกติ",
  "If you start wheezing or coughing often, stop and seek medical care right away.":
    "หากเริ่มหายใจมีเสียงหวีดหรือไอบ่อย ให้หยุดกิจกรรมและไปพบแพทย์ทันที",
  "Avoid busy roads and check the air again before leaving.":
    "หลีกเลี่ยงถนนที่มีรถหนาแน่น และตรวจคุณภาพอากาศอีกครั้งก่อนออกเดินทาง",
  "Keep your prescribed inhaler nearby and follow your asthma action plan. Seek help for unusual symptoms.":
    "พกยาพ่นที่แพทย์สั่งและปฏิบัติตามแผนดูแลหอบหืดของคุณ หากมีอาการผิดปกติให้ขอความช่วยเหลือทางการแพทย์",
  "Carry prescribed medication and follow your care plan. Seek medical help for unusual symptoms.":
    "พกยาที่แพทย์สั่งและปฏิบัติตามแผนการรักษา หากมีอาการผิดปกติให้ไปพบแพทย์",
  "Limit dust exposure and watch for symptoms. Seek medical care promptly if you feel unwell.":
    "ลดการสัมผัสฝุ่นและสังเกตอาการ หากรู้สึกไม่สบายให้รีบไปพบแพทย์",
  "If you start coughing or your eyes sting, take a break where the air is clean.":
    "หากเริ่มไอหรือแสบตา ให้หยุดพักในที่ที่อากาศสะอาด",
  "Set a health profile to see tips for your situation.": "ตั้งค่าโปรไฟล์สุขภาพเพื่อดูคำแนะนำที่เหมาะกับคุณ",
};

export function thaiPlan(text: string): string {
  return Object.hasOwn(messages, text) ? messages[text] : text;
}
