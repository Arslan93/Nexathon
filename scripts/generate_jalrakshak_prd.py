from pathlib import Path
from datetime import date

from reportlab.lib import colors
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    PageTemplate,
    PageBreak,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    KeepTogether,
    HRFlowable,
)
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Polygon, Circle


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf" / "JalRakshak_Product_Requirements_Document.pdf"

PAGE_W, PAGE_H = A4
MARGIN_X = 18 * mm
MARGIN_TOP = 19 * mm
MARGIN_BOTTOM = 17 * mm
CONTENT_W = PAGE_W - (2 * MARGIN_X)

NAVY = HexColor("#102A43")
BLUE = HexColor("#1677C8")
CYAN = HexColor("#38BDF8")
PALE_BLUE = HexColor("#EAF6FF")
PALE_CYAN = HexColor("#ECFEFF")
GREEN = HexColor("#2CA25F")
PALE_GREEN = HexColor("#EAF8EF")
YELLOW = HexColor("#F5B700")
PALE_YELLOW = HexColor("#FFF7D6")
RED = HexColor("#D64545")
PALE_RED = HexColor("#FDECEC")
SLATE = HexColor("#486581")
MID = HexColor("#829AB1")
LIGHT = HexColor("#D9E2EC")
OFFWHITE = HexColor("#F7FAFC")
WHITE = colors.white
BLACK = HexColor("#1F2933")


styles = getSampleStyleSheet()
styles.add(ParagraphStyle(
    name="CoverTitle", fontName="Helvetica-Bold", fontSize=28, leading=32,
    textColor=WHITE, alignment=TA_LEFT, spaceAfter=10,
))
styles.add(ParagraphStyle(
    name="CoverSub", fontName="Helvetica", fontSize=12.5, leading=18,
    textColor=HexColor("#D9F0FF"), alignment=TA_LEFT,
))
styles.add(ParagraphStyle(
    name="H1x", fontName="Helvetica-Bold", fontSize=19, leading=23,
    textColor=NAVY, spaceBefore=4, spaceAfter=10, keepWithNext=True,
))
styles.add(ParagraphStyle(
    name="H2x", fontName="Helvetica-Bold", fontSize=12.2, leading=15,
    textColor=BLUE, spaceBefore=9, spaceAfter=5, keepWithNext=True,
))
styles.add(ParagraphStyle(
    name="H3x", fontName="Helvetica-Bold", fontSize=9.8, leading=12.5,
    textColor=NAVY, spaceBefore=6, spaceAfter=3, keepWithNext=True,
))
styles.add(ParagraphStyle(
    name="Bodyx", fontName="Helvetica", fontSize=8.6, leading=12.2,
    textColor=BLACK, spaceAfter=5,
))
styles.add(ParagraphStyle(
    name="Smallx", fontName="Helvetica", fontSize=7.4, leading=10,
    textColor=SLATE, spaceAfter=3,
))
styles.add(ParagraphStyle(
    name="Tinyx", fontName="Helvetica", fontSize=6.7, leading=8.4,
    textColor=SLATE,
))
styles.add(ParagraphStyle(
    name="Bulx", parent=styles["Bodyx"], leftIndent=12, firstLineIndent=-7,
    bulletIndent=0, spaceAfter=3,
))
styles.add(ParagraphStyle(
    name="Calloutx", fontName="Helvetica-Bold", fontSize=10.2, leading=14,
    textColor=NAVY, alignment=TA_CENTER, spaceAfter=0,
))
styles.add(ParagraphStyle(
    name="TableHeadx", fontName="Helvetica-Bold", fontSize=7.4, leading=9,
    textColor=WHITE,
))
styles.add(ParagraphStyle(
    name="TableCellx", fontName="Helvetica", fontSize=7.2, leading=9.2,
    textColor=BLACK,
))
styles.add(ParagraphStyle(
    name="TableCellBoldx", fontName="Helvetica-Bold", fontSize=7.2, leading=9.2,
    textColor=NAVY,
))
styles.add(ParagraphStyle(
    name="Codex", fontName="Courier", fontSize=7.1, leading=10,
    textColor=NAVY, backColor=HexColor("#F1F5F9"), borderColor=LIGHT,
    borderWidth=0.5, borderPadding=6, spaceAfter=6,
))


def P(text, style="Bodyx"):
    return Paragraph(text, styles[style])


def bullet(text):
    return Paragraph("&#8226; " + text, styles["Bulx"])


def section_title(number, title, subtitle=None):
    items = [P(f"{number}. {title}", "H1x")]
    if subtitle:
        items.append(P(subtitle, "Smallx"))
    items.append(HRFlowable(width="100%", thickness=1.2, color=CYAN, spaceBefore=1, spaceAfter=8))
    return items


def callout(title, body, bg=PALE_BLUE, accent=BLUE):
    data = [[P(title, "H3x")], [P(body, "Bodyx")]]
    t = Table(data, colWidths=[CONTENT_W - 4], hAlign="LEFT")
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), bg),
        ("BOX", (0, 0), (-1, -1), 0.8, accent),
        ("LINEBEFORE", (0, 0), (0, -1), 4, accent),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, 0), 7),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 7),
    ]))
    return t


def make_table(headers, rows, widths, header_bg=NAVY, repeat=1):
    data = [[P(str(h), "TableHeadx") for h in headers]]
    for row in rows:
        cells = []
        for idx, value in enumerate(row):
            style = "TableCellBoldx" if idx == 0 else "TableCellx"
            cells.append(P(str(value), style))
        data.append(cells)
    t = Table(data, colWidths=widths, repeatRows=repeat, hAlign="LEFT")
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), header_bg),
        ("TEXTCOLOR", (0, 0), (-1, 0), WHITE),
        ("GRID", (0, 0), (-1, -1), 0.35, LIGHT),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, OFFWHITE]),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return t


def arrow(d, x1, y1, x2, y2, color=BLUE):
    d.add(Line(x1, y1, x2, y2, strokeColor=color, strokeWidth=1.5))
    import math
    angle = math.atan2(y2 - y1, x2 - x1)
    size = 5
    a1 = angle + 2.55
    a2 = angle - 2.55
    d.add(Polygon([
        x2, y2,
        x2 + size * math.cos(a1), y2 + size * math.sin(a1),
        x2 + size * math.cos(a2), y2 + size * math.sin(a2),
    ], fillColor=color, strokeColor=color))


def box(d, x, y, w, h, title, subtitle="", fill=PALE_BLUE, stroke=BLUE, title_size=8.3):
    d.add(Rect(x, y, w, h, rx=6, ry=6, fillColor=fill, strokeColor=stroke, strokeWidth=1.1))
    d.add(String(x + w / 2, y + h - 14, title, fontName="Helvetica-Bold",
                 fontSize=title_size, fillColor=NAVY, textAnchor="middle"))
    if subtitle:
        lines = subtitle.split("|")
        for i, line in enumerate(lines[:3]):
            d.add(String(x + w / 2, y + h - 27 - i * 9, line, fontName="Helvetica",
                         fontSize=6.5, fillColor=SLATE, textAnchor="middle"))


def system_flow():
    w, h = CONTENT_W, 272
    d = Drawing(w, h)
    d.add(Rect(0, 0, w, h, rx=8, ry=8, fillColor=OFFWHITE, strokeColor=LIGHT))
    d.add(String(12, h - 18, "End-to-end flood intelligence flow", fontName="Helvetica-Bold",
                 fontSize=10, fillColor=NAVY))

    xs = [16, 105, 194, 283, 372]
    titles = ["Rainfall", "Elevation", "Drainage", "Road graph", "Citizen reports"]
    subtitles = ["live or mock|30/60/90 min", "low points|slope", "capacity|blockage", "streets|safe places", "GPS + photo|confidence"]
    for x, t, s in zip(xs, titles, subtitles):
        box(d, x, 196, 76, 52, t, s, fill=PALE_CYAN, stroke=CYAN, title_size=7.6)
        arrow(d, x + 38, 196, 226, 170, color=MID)

    box(d, 166, 117, 120, 52, "Data normalization", "grid/road segments|freshness checks", fill=PALE_BLUE)
    arrow(d, 226, 117, 226, 104)
    box(d, 153, 52, 146, 52, "Flood-risk engine", "score + confidence|current and forecast", fill=PALE_YELLOW, stroke=YELLOW)

    arrow(d, 153, 78, 119, 78)
    box(d, 18, 50, 100, 55, "Risk map", "green / yellow / red|time slider", fill=PALE_GREEN, stroke=GREEN)
    arrow(d, 299, 78, 331, 78)
    box(d, 332, 50, 100, 55, "Safe routing", "avoid current and|predicted danger", fill=PALE_GREEN, stroke=GREEN)
    arrow(d, 68, 50, 68, 35)
    arrow(d, 382, 50, 382, 35)
    box(d, 84, 6, 283, 29, "Citizen alerts + Authority dashboard + Incident priorities", "", fill=PALE_RED, stroke=RED)
    return d


def citizen_flow():
    w, h = CONTENT_W, 252
    d = Drawing(w, h)
    d.add(Rect(0, 0, w, h, rx=8, ry=8, fillColor=OFFWHITE, strokeColor=LIGHT))
    d.add(String(12, h - 18, "Primary citizen journey", fontName="Helvetica-Bold", fontSize=10, fillColor=NAVY))
    y = 162
    xs = [12, 101, 190, 279, 368]
    titles = ["Open app", "Allow location", "View risk", "Choose destination", "Get safe route"]
    subs = ["demo works|without sign-in", "or select point|on map", "now + forecast|confidence", "hospital / shelter|custom point", "route + reason|ETA"]
    for x, title, sub in zip(xs, titles, subs):
        box(d, x, y, 76, 56, title, sub, fill=PALE_BLUE)
    for x in [88, 177, 266, 355]:
        arrow(d, x, y + 28, x + 13, y + 28)

    box(d, 101, 72, 104, 50, "Optional report", "water level|photo + GPS", fill=PALE_YELLOW, stroke=YELLOW)
    arrow(d, 50, y, 136, 122, color=MID)
    box(d, 247, 72, 104, 50, "Verify report", "duplicate match|confidence score", fill=PALE_YELLOW, stroke=YELLOW)
    arrow(d, 205, 97, 247, 97, color=MID)
    box(d, 167, 10, 118, 42, "Map refreshes", "risk and route update", fill=PALE_GREEN, stroke=GREEN)
    arrow(d, 299, 72, 258, 52, color=GREEN)
    arrow(d, 226, 52, 406, 162, color=GREEN)
    return d


def architecture_flow():
    w, h = CONTENT_W, 305
    d = Drawing(w, h)
    d.add(Rect(0, 0, w, h, rx=8, ry=8, fillColor=OFFWHITE, strokeColor=LIGHT))
    d.add(String(12, h - 18, "Portable prototype architecture", fontName="Helvetica-Bold", fontSize=10, fillColor=NAVY))

    box(d, 20, 219, 185, 54, "React web app", "Leaflet map | PWA shell|citizen + authority views", fill=PALE_CYAN, stroke=CYAN)
    box(d, 248, 219, 185, 54, "Browser on any PC", "localhost:3000|no installation beyond Docker", fill=PALE_CYAN, stroke=CYAN)
    arrow(d, 248, 246, 205, 246, color=CYAN)

    box(d, 132, 142, 188, 54, "FastAPI service", "REST API | validation|OpenAPI docs", fill=PALE_BLUE, stroke=BLUE)
    arrow(d, 112, 219, 168, 196)
    arrow(d, 341, 219, 284, 196)

    box(d, 12, 60, 125, 54, "Risk engine", "explainable scoring|30/60/90 min", fill=PALE_YELLOW, stroke=YELLOW)
    box(d, 164, 60, 125, 54, "Route engine", "NetworkX graph|unsafe edge penalties", fill=PALE_YELLOW, stroke=YELLOW)
    box(d, 316, 60, 125, 54, "Report service", "validation|confidence + status", fill=PALE_YELLOW, stroke=YELLOW)
    for x in [74, 226, 378]:
        arrow(d, 226, 142, x, 114, color=MID)

    box(d, 54, 7, 150, 30, "SQLite + bundled seed data", "", fill=PALE_GREEN, stroke=GREEN)
    box(d, 247, 7, 150, 30, "Local GeoJSON road network", "", fill=PALE_GREEN, stroke=GREEN)
    arrow(d, 136, 60, 129, 37, color=GREEN)
    arrow(d, 226, 60, 322, 37, color=GREEN)
    arrow(d, 316, 60, 181, 37, color=GREEN)
    return d


def risk_scale_drawing():
    w, h = CONTENT_W, 84
    d = Drawing(w, h)
    d.add(String(0, 70, "Example street risk classification", fontName="Helvetica-Bold", fontSize=9, fillColor=NAVY))
    blocks = [
        (0, GREEN, "0-29", "LOW", "Normal routing"),
        (113, YELLOW, "30-59", "MODERATE", "Warn and penalize"),
        (226, HexColor("#F47A33"), "60-79", "HIGH", "Avoid if possible"),
        (339, RED, "80-100", "SEVERE", "Block road"),
    ]
    for x, c, score, label, action in blocks:
        d.add(Rect(x, 18, 104, 38, rx=4, ry=4, fillColor=c, strokeColor=c))
        d.add(String(x + 52, 42, f"{score}  {label}", fontName="Helvetica-Bold", fontSize=7.4,
                     fillColor=WHITE, textAnchor="middle"))
        d.add(String(x + 52, 27, action, fontName="Helvetica", fontSize=6.4,
                     fillColor=WHITE, textAnchor="middle"))
    return d


class PRDDocTemplate(BaseDocTemplate):
    def __init__(self, filename, **kwargs):
        super().__init__(filename, pagesize=A4, leftMargin=MARGIN_X, rightMargin=MARGIN_X,
                         topMargin=MARGIN_TOP, bottomMargin=MARGIN_BOTTOM, **kwargs)
        frame = Frame(MARGIN_X, MARGIN_BOTTOM, CONTENT_W, PAGE_H - MARGIN_TOP - MARGIN_BOTTOM,
                      leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0, id="main")
        self.addPageTemplates(PageTemplate(id="prd", frames=[frame], onPage=self._decorate))

    def _decorate(self, canvas, doc):
        page = canvas.getPageNumber()
        canvas.saveState()
        if page == 1:
            canvas.setFillColor(NAVY)
            canvas.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
            canvas.setFillColor(BLUE)
            canvas.circle(PAGE_W - 25 * mm, PAGE_H - 27 * mm, 38 * mm, fill=1, stroke=0)
            canvas.setFillColor(CYAN)
            canvas.circle(PAGE_W - 10 * mm, PAGE_H - 14 * mm, 18 * mm, fill=1, stroke=0)
            canvas.setFillColor(HexColor("#0B1F33"))
            canvas.rect(0, 0, PAGE_W, 48 * mm, fill=1, stroke=0)
        else:
            canvas.setStrokeColor(LIGHT)
            canvas.setLineWidth(0.5)
            canvas.line(MARGIN_X, PAGE_H - 11 * mm, PAGE_W - MARGIN_X, PAGE_H - 11 * mm)
            canvas.setFont("Helvetica-Bold", 7.5)
            canvas.setFillColor(NAVY)
            canvas.drawString(MARGIN_X, PAGE_H - 8.5 * mm, "JALRAKSHAK")
            canvas.setFont("Helvetica", 7.5)
            canvas.setFillColor(SLATE)
            canvas.drawRightString(PAGE_W - MARGIN_X, PAGE_H - 8.5 * mm, "PRODUCT REQUIREMENTS DOCUMENT")
            canvas.line(MARGIN_X, 11 * mm, PAGE_W - MARGIN_X, 11 * mm)
            canvas.setFont("Helvetica", 7)
            canvas.drawString(MARGIN_X, 7.5 * mm, "Version 1.0 | Prototype specification")
            canvas.drawRightString(PAGE_W - MARGIN_X, 7.5 * mm, f"Page {page}")
        canvas.restoreState()


def build_story():
    story = []

    # Cover
    story += [Spacer(1, 46 * mm)]
    story.append(P("JalRakshak", "CoverTitle"))
    story.append(P("Street-level flood risk prediction and safe evacuation routing", "CoverSub"))
    story.append(Spacer(1, 11 * mm))
    cover_meta = Table([
        [P("DOCUMENT", "TableHeadx"), P("Product Requirements Document (PRD)", "TableCellx")],
        [P("VERSION", "TableHeadx"), P("1.0 - Prototype baseline", "TableCellx")],
        [P("DATE", "TableHeadx"), P("4 December 2026", "TableCellx")],
        [P("TARGET", "TableHeadx"), P("NEXATHON demonstration and team implementation", "TableCellx")],
        [P("PORTABILITY", "TableHeadx"), P("One-command Docker startup on Windows, macOS and Linux", "TableCellx")],
    ], colWidths=[33 * mm, 112 * mm])
    cover_meta.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), HexColor("#163A59")),
        ("BACKGROUND", (1, 0), (1, -1), HexColor("#F4FAFF")),
        ("GRID", (0, 0), (-1, -1), 0.5, HexColor("#5CA9D6")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    story.append(cover_meta)
    story.append(Spacer(1, 11 * mm))
    story.append(P("Purpose", "CoverSub"))
    story.append(P(
        "Define a buildable, explainable and portable prototype that predicts flood risk for individual road segments, shows a 30/60/90-minute forecast, and recommends safer routes using bundled demonstration data.",
        "CoverSub",
    ))
    story.append(PageBreak())

    # Contents and document control
    story += section_title("0", "Document guide", "A shared source of truth for design, development, testing and demonstration.")
    story.append(P("How to use this PRD", "H2x"))
    story.append(P(
        "Read Sections 1-4 together before implementation. Sections 5-9 define what must be built. Sections 10-14 explain portability, testing, delivery and risk management. P0 means required for the judged prototype; P1 means valuable if time remains; P2 is future scope.",
        "Bodyx",
    ))
    contents = [
        ("1", "Product overview and vision"), ("2", "Problem, users and assumptions"),
        ("3", "Goals, non-goals and success measures"), ("4", "User journeys and flowcharts"),
        ("5", "Functional requirements"), ("6", "Flood-risk and route logic"),
        ("7", "UX and screen requirements"), ("8", "Technical architecture"),
        ("9", "Data model and API contract"), ("10", "Portable setup and demo mode"),
        ("11", "Non-functional requirements"), ("12", "Testing and acceptance criteria"),
        ("13", "Delivery plan and team ownership"), ("14", "Risks, safety and future roadmap"),
    ]
    story.append(make_table(["Section", "Purpose"], contents, [20 * mm, CONTENT_W - 20 * mm]))
    story.append(Spacer(1, 7))
    story.append(callout(
        "Product safety statement",
        "JalRakshak is an advisory prototype. It communicates estimated flood risk and confidence; it must not claim guaranteed prediction or replace official emergency instructions.",
        bg=PALE_RED, accent=RED,
    ))
    story.append(P("Decision log", "H2x"))
    decision_rows = [
        ("Portable first", "Docker Compose and bundled demo data are mandatory."),
        ("Explainable first", "The prototype uses transparent weighted scoring; ML is optional future work."),
        ("No external dependency", "Demo mode runs without API keys and can render bundled GeoJSON without online tiles."),
        ("One locality", "The judged prototype models one selected Indore locality, not an entire city."),
        ("Advisory routing", "Routes avoid high-risk roads but display a safety disclaimer and confidence."),
    ]
    story.append(make_table(["Decision", "Reason / implication"], decision_rows, [39 * mm, CONTENT_W - 39 * mm]))
    story.append(PageBreak())

    # Section 1
    story += section_title("1", "Product overview and vision")
    story.append(callout(
        "Vision",
        "Turn broad rainfall information into street-level, time-aware actions: where risk is rising, which route is safer, and where authorities should respond first.",
    ))
    story.append(P("One-line product definition", "H2x"))
    story.append(P(
        "JalRakshak is a web-based flood intelligence prototype that combines rainfall, elevation, drainage, road and citizen-report data to estimate road-level flood risk for the next 30, 60 and 90 minutes and recommend a safer route.",
        "Bodyx",
    ))
    story.append(P("Core value proposition", "H2x"))
    for text in [
        "For citizens: answer the immediate question, <b>Which roads should I avoid and how can I reach safety?</b>",
        "For authorities: answer the operational question, <b>Where is risk increasing and which incident needs attention first?</b>",
        "For the hackathon: demonstrate an end-to-end transformation from incoming data to a visible decision on a live map.",
    ]:
        story.append(bullet(text))
    story.append(Spacer(1, 5))
    story.append(system_flow())
    story.append(P("Prototype boundary", "H2x"))
    boundary_rows = [
        ("Geography", "One preselected neighborhood/locality in Indore represented by bundled GeoJSON."),
        ("Time horizon", "Current, +30, +60 and +90 minutes."),
        ("Users", "Citizen and municipal operator; no complex identity system in P0."),
        ("Data", "Synthetic/demo data by default; live weather is optional."),
        ("Device", "Responsive desktop and mobile browser."),
    ]
    story.append(make_table(["Boundary", "Prototype commitment"], boundary_rows, [34 * mm, CONTENT_W - 34 * mm]))
    story.append(PageBreak())

    # Section 2
    story += section_title("2", "Problem, users and assumptions")
    story.append(P("Problem statement", "H2x"))
    story.append(P(
        "City-level rain alerts do not identify which streets are likely to become unsafe, when conditions may worsen, or which alternate route a person should use. Authorities also receive fragmented field observations without a common priority view. The result is delayed, uncertain decision-making during rapidly changing rainfall events.",
        "Bodyx",
    ))
    persona_rows = [
        ("Citizen / commuter", "Needs a simple risk map and a safer route to home, hospital or shelter.", "Mobile browser; minimal technical knowledge."),
        ("Municipal operator", "Needs incident priorities, evidence, confidence and road status controls.", "Desktop dashboard; monitors multiple zones."),
        ("Field responder", "Needs a clear destination, road condition and incident details.", "Mobile device; may have unstable connectivity."),
        ("Demo administrator", "Needs deterministic scenarios and a reset button for reliable judging.", "Laptop running Docker."),
    ]
    story.append(P("Primary personas", "H2x"))
    story.append(make_table(["Persona", "Primary need", "Context"], persona_rows,
                            [34 * mm, 77 * mm, CONTENT_W - 111 * mm]))
    story.append(P("Key assumptions", "H2x"))
    for text in [
        "A road graph, elevation values and approximate drainage condition are bundled for the selected locality.",
        "The demo uses deterministic rainfall scenarios so every team member can reproduce the same outcome.",
        "Risk is computed per road segment rather than per household or building.",
        "Citizen reports influence the score only after validation and confidence checks.",
        "Official closures override calculated routing decisions.",
        "The application may use live internet services when available, but the judged flow must not depend on them.",
    ]:
        story.append(bullet(text))
    story.append(P("Constraints", "H2x"))
    constraints = [
        ("Time", "Hackathon-scale build; P0 must be achievable by a small student team."),
        ("Data quality", "Drainage capacity and historical flood labels may be incomplete."),
        ("Safety", "The output is advisory and must include confidence and disclaimers."),
        ("Cost", "Use open-source software and free-tier or local services."),
        ("Hardware", "No sensor is required; sensors remain an optional extension."),
    ]
    story.append(make_table(["Constraint", "Design response"], constraints, [31 * mm, CONTENT_W - 31 * mm]))
    story.append(PageBreak())

    # Section 3
    story += section_title("3", "Goals, non-goals and success measures")
    goals = [
        ("G1", "Make risk visible", "Color every mapped road segment by current and forecast risk."),
        ("G2", "Recommend action", "Generate a safer route that avoids severe current and predicted risk."),
        ("G3", "Explain the result", "Show risk factors, score and confidence for a selected street."),
        ("G4", "Support reporting", "Accept a geolocated incident and update its confidence/status."),
        ("G5", "Run anywhere", "Launch locally with one documented Docker command and no required API key."),
        ("G6", "Demonstrate reliably", "Provide seed scenarios, reset control and a scripted five-minute demo."),
    ]
    story.append(P("Product goals", "H2x"))
    story.append(make_table(["ID", "Goal", "Measurable outcome"], goals, [14 * mm, 37 * mm, CONTENT_W - 51 * mm]))
    non_goals = [
        "Certified emergency forecasting or guaranteed public-safety decisions.",
        "Full-city hydrological simulation, storm-water engineering or sensor deployment.",
        "Automatic dispatch of police, ambulance or rescue teams.",
        "Biometric identity, payments, blockchain or a complex citizen account system.",
        "Training a deep-learning model without a credible labeled dataset.",
    ]
    story.append(P("Non-goals for version 1.0", "H2x"))
    for text in non_goals:
        story.append(bullet(text))
    story.append(P("Prototype success metrics", "H2x"))
    metrics = [
        ("Startup", "Fresh PC reaches the app in 10 minutes or less after Docker is installed."),
        ("Scenario reliability", "Reset and replay produce the same visible risk and route result."),
        ("Route behavior", "A severe road is never used when a connected safer alternative exists."),
        ("Explainability", "Every segment displays top contributing factors and confidence."),
        ("Responsiveness", "Risk refresh and rerouting complete within 2 seconds for demo data."),
        ("Usability", "A new user can obtain a safe route in 3 actions or fewer after location selection."),
    ]
    story.append(make_table(["Measure", "Acceptance target"], metrics, [33 * mm, CONTENT_W - 33 * mm]))
    story.append(PageBreak())

    # Section 4
    story += section_title("4", "User journeys and flowcharts")
    story.append(citizen_flow())
    story.append(P("Citizen journey rules", "H2x"))
    for text in [
        "The first screen must show the map and demo scenario; sign-in cannot block the journey.",
        "The user can use device location or tap a point on the map.",
        "The route result must state why it changed, such as 'Road A avoided: severe predicted risk at +30 min'.",
        "If no safe route is available, the system must clearly say so and show the nearest known safe point; it must not quietly return a dangerous route.",
        "Reports begin as unverified and display their confidence/status.",
    ]:
        story.append(bullet(text))
    story.append(P("Authority incident flow", "H2x"))
    authority_rows = [
        ("1. Detect", "Dashboard shows a new citizen report or a rising forecast risk."),
        ("2. Review", "Operator views location, photo placeholder, time, duplicate count and confidence."),
        ("3. Decide", "Operator verifies, rejects or requests field validation."),
        ("4. Act", "Operator marks road open, restricted or closed and adds a note."),
        ("5. Propagate", "Risk map and all future routes reflect the official status immediately."),
    ]
    story.append(make_table(["Stage", "Expected system behavior"], authority_rows, [31 * mm, CONTENT_W - 31 * mm]))
    story.append(P("Demo administrator flow", "H2x"))
    story.append(P(
        "Select scenario -> Reset seed data -> Start rainfall -> Advance to +30/+60/+90 -> Add blocked-drain report -> Observe risk increase -> Request route -> Close a road -> Observe reroute -> Reset.",
        "Codex",
    ))
    story.append(PageBreak())

    # Section 5
    story += section_title("5", "Functional requirements")
    requirements = [
        ("FR-01", "P0", "Map", "Render bundled roads, safe places, incidents and risk colors."),
        ("FR-02", "P0", "Forecast", "Switch between Now, +30, +60 and +90 minutes."),
        ("FR-03", "P0", "Risk detail", "Show score, level, confidence and contributing factors for a road."),
        ("FR-04", "P0", "Routing", "Accept start/destination and return a safer route with reason summary."),
        ("FR-05", "P0", "Rerouting", "Recalculate when risk, road status or selected forecast time changes."),
        ("FR-06", "P0", "Reporting", "Submit category, location, water level, description and optional image."),
        ("FR-07", "P0", "Validation", "Reject missing/invalid coordinates and duplicate rapid submissions."),
        ("FR-08", "P0", "Authority", "List incidents ordered by severity, confidence and recency."),
        ("FR-09", "P0", "Road control", "Operator sets road open, restricted or closed."),
        ("FR-10", "P0", "Demo", "Load, start, pause, advance and reset deterministic scenarios."),
        ("FR-11", "P0", "Portability", "Operate without login, sensor, paid service or API key in demo mode."),
        ("FR-12", "P1", "Alerts", "Display an in-app warning when the user's area crosses a threshold."),
        ("FR-13", "P1", "Evidence", "Store report image and simple verification history."),
        ("FR-14", "P1", "Live weather", "Use a configured provider with fallback to mock data."),
        ("FR-15", "P1", "Export", "Export incidents and segment risks as CSV/JSON."),
        ("FR-16", "P2", "Sensors", "Ingest water-level sensor readings."),
        ("FR-17", "P2", "Localization", "Hindi and English interface/voice alerts."),
    ]
    story.append(make_table(["ID", "Priority", "Area", "Requirement"], requirements,
                            [17 * mm, 18 * mm, 28 * mm, CONTENT_W - 63 * mm]))
    story.append(P("Priority rule", "H2x"))
    story.append(P(
        "A feature is not P0 unless it supports the core judged story: predict risk, explain risk, route safely, accept a report, support authority action, or make the demo portable and repeatable.",
        "Bodyx",
    ))
    story.append(PageBreak())

    # Section 6
    story += section_title("6", "Flood-risk and route logic")
    story.append(P("Transparent risk model", "H2x"))
    story.append(P(
        "Each road segment receives normalized inputs from 0 to 100. The prototype calculates a weighted score and then applies official overrides. Weights must be configurable, not hard-coded in the interface.",
        "Bodyx",
    ))
    story.append(P(
        "risk = 0.35 x rainfall + 0.25 x elevation_exposure + 0.20 x drainage_risk + 0.10 x history + 0.10 x citizen_signal",
        "Codex",
    ))
    factors = [
        ("Rainfall", "35%", "Current or forecast intensity and accumulation."),
        ("Elevation exposure", "25%", "Relative low point and slope toward the segment."),
        ("Drainage risk", "20%", "Capacity proxy, blockage and maintenance condition."),
        ("Historical flooding", "10%", "Demo label or known frequency for the segment."),
        ("Citizen signal", "10%", "Confidence-weighted nearby recent reports."),
    ]
    story.append(make_table(["Factor", "Default weight", "Meaning"], factors,
                            [39 * mm, 27 * mm, CONTENT_W - 66 * mm]))
    story.append(Spacer(1, 6))
    story.append(risk_scale_drawing())
    story.append(P("Confidence score", "H2x"))
    story.append(P(
        "Confidence is separate from risk. A high-risk result based only on simulated rainfall may have medium confidence; a matching sensor or multiple recent reports can increase confidence. Display Low, Medium or High plus the reason.",
        "Bodyx",
    ))
    confidence_rows = [
        ("Low", "Missing or stale inputs; only one weak source."),
        ("Medium", "Core static data plus current/forecast rainfall."),
        ("High", "Multiple fresh sources agree, or an operator verifies the condition."),
    ]
    story.append(make_table(["Level", "Example rule"], confidence_rows, [29 * mm, CONTENT_W - 29 * mm]))
    story.append(P("Routing rules", "H2x"))
    for text in [
        "Base edge cost is travel distance or estimated travel time.",
        "Moderate risk multiplies cost; high risk receives a large penalty; severe risk is blocked.",
        "Official road closure always blocks the segment, regardless of model score.",
        "The selected forecast horizon influences routing, so a road predicted to flood soon is avoided before it becomes severe.",
        "If every path is unsafe or disconnected, return 'No safe route found' with nearest safe place candidates.",
    ]:
        story.append(bullet(text))
    story.append(PageBreak())

    # Section 7
    story += section_title("7", "UX and screen requirements")
    screens = [
        ("S1 Citizen map", "Default", "Map, time selector, risk legend, locate button, report button and route panel."),
        ("S2 Road detail", "Map tap", "Road name/ID, score, level, confidence, top factors and last update."),
        ("S3 Route panel", "Destination selected", "Safe route, ETA/distance, avoided risks, disclaimer and alternatives."),
        ("S4 Report form", "Report action", "Category, location, water level, note, optional photo and consent."),
        ("S5 Authority dashboard", "Authority mode", "Risk summary, incident queue, map filters and road status action."),
        ("S6 Scenario control", "Demo mode", "Scenario selector, timeline, reset, start/pause and seed status."),
        ("S7 System status", "Always accessible", "Demo/live mode, data freshness, API health and application version."),
    ]
    story.append(make_table(["Screen", "Entry", "Required content"], screens,
                            [37 * mm, 31 * mm, CONTENT_W - 68 * mm]))
    story.append(P("Visual rules", "H2x"))
    for text in [
        "Never rely only on color: pair each risk color with a label and score range.",
        "Use a persistent legend: Low, Moderate, High and Severe/Closed.",
        "Keep primary citizen actions reachable with one hand on mobile-sized screens.",
        "Show timestamps and freshness for reports and predictions.",
        "Use plain language such as 'Avoid this road' instead of model terminology.",
        "Display 'Demo data' prominently whenever synthetic data is active.",
    ]:
        story.append(bullet(text))
    story.append(P("Required empty/error states", "H2x"))
    error_rows = [
        ("No GPS", "Ask the user to tap a starting point; do not block the app."),
        ("No route", "Explain that no safe connected path was found and show safe places."),
        ("Weather unavailable", "Continue with bundled demo scenario and show a status banner."),
        ("Report rejected", "State the validation reason and preserve entered text where safe."),
        ("Backend unavailable", "Show retry action and health status; avoid a blank map."),
    ]
    story.append(make_table(["State", "Expected behavior"], error_rows, [36 * mm, CONTENT_W - 36 * mm]))
    story.append(PageBreak())

    # Section 8
    story += section_title("8", "Technical architecture")
    story.append(architecture_flow())
    story.append(P("Recommended prototype stack", "H2x"))
    stack = [
        ("Frontend", "React + Vite + Leaflet", "Fast, familiar and suitable for a responsive map UI."),
        ("Backend", "Python FastAPI", "Clear validation, automatic API documentation and simple risk logic."),
        ("Routing", "NetworkX", "Portable graph algorithms without an external routing server."),
        ("Storage", "SQLite", "One local file, zero database administration for the prototype."),
        ("Spatial seed", "GeoJSON", "Human-readable and easy to bundle, inspect and replace."),
        ("Packaging", "Docker Compose", "Reproducible startup across major desktop operating systems."),
        ("Tests", "Pytest + Vitest", "Backend and frontend regression coverage."),
    ]
    story.append(make_table(["Layer", "Choice", "Reason"], stack,
                            [30 * mm, 47 * mm, CONTENT_W - 77 * mm]))
    story.append(P("Service responsibilities", "H2x"))
    for text in [
        "Frontend owns presentation, map interaction, local UI state and friendly error handling.",
        "API owns validation, scenario state, risk calculation, routing, incident workflow and data persistence.",
        "Risk engine is a pure module with deterministic inputs/outputs so it can be unit-tested independently.",
        "Route engine consumes the current segment risk snapshot; it does not calculate flood risk itself.",
        "Seed loader can reset the database to a known scenario at any time in demo mode.",
    ]:
        story.append(bullet(text))
    story.append(PageBreak())

    # Section 9
    story += section_title("9", "Data model and API contract")
    entities = [
        ("RoadSegment", "id, name, geometry, length_m, elevation_score, drainage_score, history_score, official_status"),
        ("RiskSnapshot", "segment_id, horizon_min, score, level, confidence, factors, calculated_at"),
        ("IncidentReport", "id, category, coordinates, water_level, note, image_path, status, confidence, created_at"),
        ("SafePlace", "id, type, name, coordinates, capacity_note, active"),
        ("WeatherFrame", "scenario_id, timestamp, rainfall_intensity, accumulation, source"),
        ("Scenario", "id, name, description, start_time, current_step, active"),
    ]
    story.append(P("Minimum data entities", "H2x"))
    story.append(make_table(["Entity", "Minimum fields"], entities, [36 * mm, CONTENT_W - 36 * mm]))
    endpoints = [
        ("GET", "/api/health", "Version, mode, database and seed status."),
        ("GET", "/api/segments?horizon=30", "Road geometry with risk level and confidence."),
        ("GET", "/api/segments/{id}", "Risk explanation and timeline for one segment."),
        ("POST", "/api/routes", "Safer route for start, destination and horizon."),
        ("GET", "/api/safe-places", "Active hospitals, shelters and assembly points."),
        ("POST", "/api/incidents", "Create a validated citizen report."),
        ("PATCH", "/api/incidents/{id}", "Verify, reject or update incident status."),
        ("PATCH", "/api/segments/{id}/status", "Apply an official road status."),
        ("GET", "/api/scenarios", "List bundled demonstration scenarios."),
        ("POST", "/api/scenarios/{id}/reset", "Restore deterministic seed state."),
        ("POST", "/api/scenarios/{id}/advance", "Advance rainfall to the next timeline step."),
    ]
    story.append(P("Minimum API endpoints", "H2x"))
    story.append(make_table(["Method", "Path", "Purpose"], endpoints,
                            [17 * mm, 57 * mm, CONTENT_W - 74 * mm]))
    story.append(P("Route response example", "H2x"))
    story.append(P(
        '{<br/>  "status": "safe_route_found",<br/>  "horizon_min": 30,<br/>  "distance_m": 1840,<br/>  "segment_ids": ["R12", "R18", "R21"],<br/>  "avoided": [{"segment_id": "R09", "reason": "severe predicted risk"}],<br/>  "disclaimer": "Advisory estimate - follow official instructions."<br/>}',
        "Codex",
    ))
    story.append(PageBreak())

    # Section 10
    story += section_title("10", "Portable setup and demo mode", "This section is a release requirement, not optional documentation.")
    story.append(callout(
        "Definition of portable",
        "A teammate can copy or clone the project to another Windows, macOS or Linux computer, install Docker Desktop/Engine, run one command, and reproduce the core demo without API keys or manual database setup.",
        bg=PALE_GREEN, accent=GREEN,
    ))
    story.append(P("Required repository structure", "H2x"))
    story.append(P(
        "jalrakshak/<br/>"
        "|-- frontend/                 React application<br/>"
        "|-- backend/                  FastAPI application and tests<br/>"
        "|-- data/                     GeoJSON, scenarios and seed database inputs<br/>"
        "|-- docs/                     PRD, demo script and screenshots<br/>"
        "|-- .env.example              Safe configuration template<br/>"
        "|-- docker-compose.yml        Complete local stack<br/>"
        "|-- README.md                 Quick start and troubleshooting<br/>"
        "`-- Makefile or scripts/       Optional convenience commands",
        "Codex",
    ))
    story.append(P("Required quick start", "H2x"))
    story.append(P(
        "1. Install Docker Desktop (Windows/macOS) or Docker Engine with Compose (Linux).<br/>"
        "2. Copy <b>.env.example</b> to <b>.env</b>. Defaults must already work.<br/>"
        "3. From the project root run:<br/><br/>"
        "docker compose up --build<br/><br/>"
        "4. Open <b>http://localhost:3000</b>.<br/>"
        "5. Confirm <b>Demo mode</b> and <b>Scenario ready</b> are visible.<br/>"
        "6. To stop: <b>docker compose down</b>.",
        "Bodyx",
    ))
    story.append(P("Default environment configuration", "H2x"))
    story.append(P(
        "APP_MODE=demo<br/>"
        "WEATHER_PROVIDER=mock<br/>"
        "MAP_MODE=bundled_geojson<br/>"
        "DATABASE_URL=sqlite:////data/jalrakshak.db<br/>"
        "DEMO_SCENARIO=indore_cloudburst<br/>"
        "FRONTEND_PORT=3000<br/>"
        "BACKEND_PORT=8000<br/>"
        "LIVE_WEATHER_API_KEY=",
        "Codex",
    ))
    story.append(P("Portability requirements", "H2x"))
    portability = [
        ("PR-01", "All runtime dependencies are declared in Dockerfiles/lock files."),
        ("PR-02", "Container startup creates or migrates SQLite and loads seed data automatically."),
        ("PR-03", "No absolute local file paths appear in code or configuration."),
        ("PR-04", "Demo mode requires no credentials, cloud account or internet service."),
        ("PR-05", "Health checks prevent the frontend from starting before the API is ready."),
        ("PR-06", "README includes Windows PowerShell, macOS/Linux and common port-conflict guidance."),
        ("PR-07", "A reset command restores known data: docker compose exec backend python -m app.seed --reset."),
        ("PR-08", "Uploaded demo images use a named Docker volume and are safe to delete/reset."),
    ]
    story.append(make_table(["ID", "Requirement"], portability, [19 * mm, CONTENT_W - 19 * mm]))
    story.append(PageBreak())

    # Section 11
    story += section_title("11", "Non-functional requirements")
    nfr = [
        ("Performance", "Map load under 3 seconds after containers are ready; risk/routing response under 2 seconds for seed data."),
        ("Reliability", "Scenario reset is idempotent; repeat runs produce the same scores and route."),
        ("Accessibility", "Risk labels are not color-only; keyboard focus and readable contrast are required."),
        ("Responsive design", "Core citizen journey works at 360 px width and on desktop."),
        ("Security", "Validate payloads, restrict upload type/size, avoid exposed secrets and sanitize displayed text."),
        ("Privacy", "No citizen name or phone number is required in P0; strip image metadata if images are stored."),
        ("Observability", "Structured logs include request ID, scenario, error and processing time without personal data."),
        ("Maintainability", "Risk weights, thresholds and scenario inputs are configuration, not UI constants."),
        ("Compatibility", "Latest Chrome, Edge and Firefox; Safari is best effort."),
        ("Documentation", "README, architecture note, API docs and a five-minute demo script are included."),
    ]
    story.append(make_table(["Quality", "Requirement"], nfr, [35 * mm, CONTENT_W - 35 * mm]))
    story.append(P("Security checklist", "H2x"))
    for text in [
        "Use server-side schema validation for coordinates, categories and status values.",
        "Allow only JPEG/PNG uploads with a small configured size limit; generate server-side names.",
        "Do not commit live API keys; provide only .env.example.",
        "In production, protect authority actions with authentication and role checks; for P0, clearly label the demo authority mode.",
        "Avoid collecting identity or precise movement history that is not required for the prototype.",
    ]:
        story.append(bullet(text))
    story.append(P("Advisory disclaimer", "H2x"))
    story.append(P(
        "Suggested interface copy: <b>'JalRakshak shows estimated risk using available data. Conditions can change quickly. Follow official emergency instructions and never enter moving flood water.'</b>",
        "Bodyx",
    ))
    story.append(PageBreak())

    # Section 12
    story += section_title("12", "Testing and acceptance criteria")
    acceptance = [
        ("AC-01", "Fresh installation", "On a supported PC with Docker, the documented command starts the app and loads a scenario."),
        ("AC-02", "Risk timeline", "Selecting Now/+30/+60/+90 changes at least one segment according to seed data."),
        ("AC-03", "Risk explanation", "Selecting a segment shows score, level, confidence, factors and updated time."),
        ("AC-04", "Safe route", "The returned route excludes every severe or officially closed segment."),
        ("AC-05", "Dynamic reroute", "A new verified blockage causes an affected route to change without restart."),
        ("AC-06", "No safe route", "The API/UI return an explicit no-safe-route result, not an unsafe fallback."),
        ("AC-07", "Report validation", "Invalid coordinates/type/oversized upload receive a clear 4xx response."),
        ("AC-08", "Authority override", "Closing a road immediately changes its map style and routing availability."),
        ("AC-09", "Reset", "Reset clears demo reports and restores the baseline score/route deterministically."),
        ("AC-10", "Offline demo", "Core flow works with external weather disabled and no API key configured."),
        ("AC-11", "Responsive UI", "Core citizen flow remains usable at 360 x 800 viewport."),
        ("AC-12", "Health visibility", "System-status screen reports frontend version, API health, mode and scenario."),
    ]
    story.append(make_table(["ID", "Test", "Pass condition"], acceptance,
                            [18 * mm, 35 * mm, CONTENT_W - 53 * mm]))
    story.append(P("Minimum automated test set", "H2x"))
    tests = [
        ("Unit", "Risk score boundaries, thresholds, confidence and official override."),
        ("Unit", "Route penalties, severe-edge exclusion and disconnected graph result."),
        ("API", "Health, segment timeline, route request, incident create/update and scenario reset."),
        ("Frontend", "Risk legend, time selector, route error and report validation states."),
        ("End-to-end", "Scenario advance -> risk change -> report -> verify -> reroute -> reset."),
        ("Portability", "Clean run on at least two different operating systems before submission."),
    ]
    story.append(make_table(["Level", "Coverage"], tests, [29 * mm, CONTENT_W - 29 * mm]))
    story.append(P("Release gate", "H2x"))
    story.append(callout(
        "Do not call the prototype ready until",
        "Every P0 requirement is demonstrated, AC-01 through AC-10 pass, another teammate reproduces the setup from README, and the five-minute demonstration completes twice after a clean reset.",
        bg=PALE_YELLOW, accent=YELLOW,
    ))
    story.append(PageBreak())

    # Section 13
    story += section_title("13", "Delivery plan and team ownership")
    phases = [
        ("Phase 1 - Foundation", "Repo, Docker, seed GeoJSON, health endpoint, map shell", "Portable empty system launches."),
        ("Phase 2 - Intelligence", "Risk scoring, timeline, confidence, risk map", "Segments visibly change by scenario."),
        ("Phase 3 - Action", "Route engine, safe places, no-route handling", "Safer route avoids severe roads."),
        ("Phase 4 - Collaboration", "Reports, verification, road status, authority queue", "Verified incident triggers reroute."),
        ("Phase 5 - Finish", "Responsive UI, tests, reset, README, demo script", "Clean setup and stable five-minute demo."),
    ]
    story.append(make_table(["Phase", "Scope", "Exit condition"], phases,
                            [37 * mm, 73 * mm, CONTENT_W - 110 * mm]))
    story.append(P("Suggested four-person ownership", "H2x"))
    ownership = [
        ("Frontend / UX", "Citizen map, route panel, report form, responsive states."),
        ("Backend / data", "API, SQLite schema, validation, seed/reset and health status."),
        ("Risk / routing", "Scoring, confidence, graph routing, tests and explanation output."),
        ("Dashboard / delivery", "Authority workflow, scenario controls, documentation, research and pitch."),
    ]
    story.append(make_table(["Owner", "Primary responsibility"], ownership, [39 * mm, CONTENT_W - 39 * mm]))
    story.append(P("Definition of done for every feature", "H2x"))
    for text in [
        "Requirement and acceptance behavior are understood by at least two team members.",
        "Happy path and one failure path are implemented.",
        "No machine-specific absolute path or secret is introduced.",
        "Relevant automated test passes inside the container.",
        "UI state is understandable without a developer explanation.",
        "README or API documentation is updated when setup/contract changes.",
    ]:
        story.append(bullet(text))
    story.append(P("Five-minute judging demo", "H2x"))
    demo = [
        ("0:00-0:35", "Problem", "General rain warnings do not tell people which street or route is unsafe."),
        ("0:35-1:10", "Baseline", "Show green map, risk legend and bundled demo mode."),
        ("1:10-2:00", "Prediction", "Advance rainfall; low streets turn yellow/red across time horizons."),
        ("2:00-2:45", "Explanation", "Open one segment and show factors and confidence."),
        ("2:45-3:35", "Safe route", "Request route; explain an avoided predicted-risk street."),
        ("3:35-4:20", "Citizen + authority", "Submit blockage, verify it and show priority queue."),
        ("4:20-4:45", "Dynamic response", "Close road and show immediate reroute."),
        ("4:45-5:00", "Close", "Low cost, portable, scalable, advisory and ready for data partnerships."),
    ]
    story.append(make_table(["Time", "Moment", "What to show"], demo,
                            [22 * mm, 31 * mm, CONTENT_W - 53 * mm]))
    story.append(PageBreak())

    # Section 14
    story += section_title("14", "Risks, safety and future roadmap")
    risks = [
        ("Incomplete drainage data", "High", "Use configurable proxies, clearly show confidence and seek municipal data later."),
        ("False citizen report", "High", "Start unverified, rate-limit, compare duplicates and allow operator review."),
        ("Unsafe routing trust", "High", "Block severe roads, return no-safe-route state and display advisory warning."),
        ("Overpromised AI", "Medium", "Use explainable rules now; add ML only with labeled validation data."),
        ("External API failure", "Medium", "Keep deterministic mock provider and bundled GeoJSON fallback."),
        ("Setup failure on judge PC", "Medium", "Ship Docker config, lock dependencies and test clean installation."),
        ("Scope expansion", "Medium", "Freeze P0; treat sensors, SMS, voice and city scale as roadmap items."),
    ]
    story.append(make_table(["Risk", "Severity", "Mitigation"], risks,
                            [43 * mm, 21 * mm, CONTENT_W - 64 * mm]))
    story.append(P("Roadmap", "H2x"))
    roadmap = [
        ("V1 - Hackathon", "One locality, demo rainfall, explainable risk, routing, reports and dashboard."),
        ("V1.1 - Pilot", "Live weather, validated local drainage data, authentication and notification service."),
        ("V2 - Field sensing", "Selected water-level sensors, sensor health and calibration."),
        ("V3 - City operations", "Multi-ward deployment, dispatch integrations, audited operator roles and analytics."),
        ("V4 - Learning model", "Validated forecasting model trained on sufficient labeled local events."),
    ]
    story.append(make_table(["Stage", "Capability"], roadmap, [36 * mm, CONTENT_W - 36 * mm]))
    story.append(P("Research and implementation references", "H2x"))
    refs = [
        ("NEXATHON event details", "https://api.unstop.com/hackathons/nexathon-school-of-computers-ips-academy-indore-1795775"),
        ("OpenStreetMap", "https://www.openstreetmap.org"),
        ("Leaflet", "https://leafletjs.com"),
        ("FastAPI", "https://fastapi.tiangolo.com"),
        ("Docker Compose", "https://docs.docker.com/compose/"),
        ("NetworkX", "https://networkx.org"),
    ]
    story.append(make_table(["Reference", "URL"], refs, [42 * mm, CONTENT_W - 42 * mm]))
    story.append(Spacer(1, 9))
    story.append(callout(
        "Final product principle",
        "The strongest prototype is not the one with the most features. It is the one that reliably demonstrates a credible chain from rainfall signal -> explainable street risk -> safer decision -> authority action on any teammate's computer.",
        bg=PALE_CYAN, accent=CYAN,
    ))
    story.append(Spacer(1, 14))
    story.append(P("END OF PRODUCT REQUIREMENTS DOCUMENT", "Calloutx"))
    return story


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc = PRDDocTemplate(str(OUT), title="JalRakshak Product Requirements Document",
                         author="JalRakshak Team", subject="Portable flood prediction prototype PRD")
    doc.build(build_story())
    print(OUT)


if __name__ == "__main__":
    main()
