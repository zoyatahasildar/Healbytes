from io import BytesIO
from typing import Any, Dict, List, Optional

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas


def generate_prescription_pdf(
    prescription_id: int,
    doctor_name: str,
    doctor_specialization: Optional[str],
    doctor_qualification: Optional[str],
    patient_name: str,
    issued_at: str,
    diagnosis: str,
    medicines: List[Dict[str, Any]],
    dosage_instructions: Optional[str],
    duration: Optional[str],
    additional_notes: Optional[str],
) -> bytes:
    """Generate a clean, printable PDF for a prescription."""
    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4

    y = height - 25 * mm
    c.setFont("Helvetica-Bold", 18)
    c.drawString(20 * mm, y, "HealBytes - Medical Prescription")
    y -= 8 * mm

    c.setFont("Helvetica", 10)
    c.drawString(20 * mm, y, f"Prescription ID: #{prescription_id}   |   Issued: {issued_at}")
    y -= 6 * mm
    c.line(20 * mm, y, width - 20 * mm, y)
    y -= 10 * mm

    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y, f"Doctor: Dr. {doctor_name}")
    y -= 5 * mm
    c.setFont("Helvetica", 10)
    if doctor_specialization or doctor_qualification:
        c.drawString(
            20 * mm,
            y,
            f"{doctor_specialization or ''} ({doctor_qualification or ''})",
        )
        y -= 6 * mm

    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y, f"Patient: {patient_name}")
    y -= 10 * mm

    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y, "Diagnosis:")
    y -= 5 * mm
    c.setFont("Helvetica", 10)
    c.drawString(24 * mm, y, diagnosis[:110])
    y -= 10 * mm

    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y, "Prescribed Medicines:")
    y -= 6 * mm

    c.setFont("Helvetica", 10)
    for idx, med in enumerate(medicines, start=1):
        line = (
            f"{idx}. {med.get('name', '')} - {med.get('dosage', '')} "
            f"| {med.get('frequency', '')} | {med.get('duration', '')}"
        )
        c.drawString(24 * mm, y, line[:105])
        y -= 5 * mm
        if med.get("instructions"):
            c.setFont("Helvetica-Oblique", 9)
            c.drawString(28 * mm, y, f"Instructions: {med['instructions']}"[:100])
            c.setFont("Helvetica", 10)
            y -= 5 * mm
        if y < 35 * mm:
            c.showPage()
            y = height - 25 * mm
            c.setFont("Helvetica", 10)

    y -= 4 * mm
    if dosage_instructions:
        c.setFont("Helvetica-Bold", 10)
        c.drawString(20 * mm, y, "General Dosage Instructions:")
        y -= 5 * mm
        c.setFont("Helvetica", 10)
        c.drawString(24 * mm, y, dosage_instructions[:110])
        y -= 7 * mm

    if duration:
        c.setFont("Helvetica-Bold", 10)
        c.drawString(20 * mm, y, f"Duration: {duration}")
        y -= 7 * mm

    if additional_notes:
        c.setFont("Helvetica-Bold", 10)
        c.drawString(20 * mm, y, "Additional Notes:")
        y -= 5 * mm
        c.setFont("Helvetica", 10)
        c.drawString(24 * mm, y, additional_notes[:110])

    c.showPage()
    c.save()
    buffer.seek(0)
    return buffer.read()
