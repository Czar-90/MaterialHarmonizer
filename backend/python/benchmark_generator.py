"""
benchmark_generator.py — Synthetic material dataset generator for MatriX profiling.

Produces N rows across 6 CPSEs with known ground-truth base_material_id.
Variation types: abbreviation, unit style, word order, light typos, hard negatives.

Usage:
    python benchmark_generator.py --rows 2500 --output benchmark_data.json --truth ground_truth.json
"""

import argparse
import json
import random
import re
import string
import uuid
from typing import List, Dict, Tuple

# ── 6 CPSEs across 3 sectors ──────────────────────────────────────────────────
CPSES = [
    ("ONGC", "Oil & Gas"),
    ("IOCL", "Oil & Gas"),
    ("NTPC", "Power"),
    ("BHEL", "Power"),
    ("SAIL", "Steel"),
    ("RINL", "Steel"),
]

# ── ~200 base materials ───────────────────────────────────────────────────────
# Each: (base_id, category, description, specifications, code_prefix)
BASE_MATERIALS: List[Tuple[str, str, str, str, str]] = [
    # ── Bearings (20) ──────────────────────────────────────────────────────────
    ("BRG-001", "bearing", "Deep Groove Ball Bearing 6204", "ID 20mm OD 47mm Width 14mm", "MAT-BRG"),
    ("BRG-002", "bearing", "Deep Groove Ball Bearing 6205", "ID 25mm OD 52mm Width 15mm", "MAT-BRG"),
    ("BRG-003", "bearing", "Deep Groove Ball Bearing 6206", "ID 30mm OD 62mm Width 16mm", "MAT-BRG"),
    ("BRG-004", "bearing", "Deep Groove Ball Bearing 6208", "ID 40mm OD 80mm Width 18mm", "MAT-BRG"),
    ("BRG-005", "bearing", "Deep Groove Ball Bearing 6210", "ID 50mm OD 90mm Width 20mm", "MAT-BRG"),
    ("BRG-006", "bearing", "Self Aligning Ball Bearing 1205", "ID 25mm OD 52mm Width 15mm", "MAT-BRG"),
    ("BRG-007", "bearing", "Tapered Roller Bearing 30205", "ID 25mm OD 52mm Width 16.25mm", "MAT-BRG"),
    ("BRG-008", "bearing", "Tapered Roller Bearing 30206", "ID 30mm OD 62mm Width 17.25mm", "MAT-BRG"),
    ("BRG-009", "bearing", "Cylindrical Roller Bearing NU205", "ID 25mm OD 52mm Width 15mm", "MAT-BRG"),
    ("BRG-010", "bearing", "Thrust Ball Bearing 51105", "ID 25mm OD 42mm Width 11mm", "MAT-BRG"),
    ("BRG-011", "bearing", "Deep Groove Ball Bearing 6305", "ID 25mm OD 62mm Width 17mm", "MAT-BRG"),
    ("BRG-012", "bearing", "Needle Roller Bearing NK20/16", "ID 20mm OD 28mm Width 16mm", "MAT-BRG"),
    ("BRG-013", "bearing", "Spherical Roller Bearing 22205", "ID 25mm OD 52mm Width 18mm", "MAT-BRG"),
    ("BRG-014", "bearing", "Angular Contact Ball Bearing 7205", "ID 25mm OD 52mm Width 15mm", "MAT-BRG"),
    ("BRG-015", "bearing", "Deep Groove Ball Bearing 6204 2RS", "ID 20mm OD 47mm Width 14mm Sealed", "MAT-BRG"),
    ("BRG-016", "bearing", "Deep Groove Ball Bearing 6204 ZZ", "ID 20mm OD 47mm Width 14mm Shielded", "MAT-BRG"),
    ("BRG-017", "bearing", "Pillow Block Bearing UCP205", "Bore 25mm Cast Iron Housing", "MAT-BRG"),
    ("BRG-018", "bearing", "Miniature Ball Bearing 608", "ID 8mm OD 22mm Width 7mm", "MAT-BRG"),
    ("BRG-019", "bearing", "Deep Groove Ball Bearing 6310", "ID 50mm OD 110mm Width 27mm", "MAT-BRG"),
    ("BRG-020", "bearing", "Double Row Ball Bearing 5205", "ID 25mm OD 52mm Width 20.6mm", "MAT-BRG"),

    # ── Valves (20) ────────────────────────────────────────────────────────────
    ("VLV-001", "valve", "Gate Valve 2 inch 150# Flanged", "CS Body ASTM A216 WCB PN16", "MAT-VLV"),
    ("VLV-002", "valve", "Gate Valve 4 inch 300# Flanged", "CS Body ASTM A216 WCB PN40", "MAT-VLV"),
    ("VLV-003", "valve", "Globe Valve 2 inch 150# Flanged", "CS Body ASTM A216 WCB", "MAT-VLV"),
    ("VLV-004", "valve", "Ball Valve 1 inch 800# Socket Weld", "SS316 Body Full Bore", "MAT-VLV"),
    ("VLV-005", "valve", "Ball Valve 2 inch 150# Flanged", "CS Body Reduced Bore", "MAT-VLV"),
    ("VLV-006", "valve", "Check Valve 3 inch 150# Flanged Swing Type", "CS Body ASTM A216 WCB", "MAT-VLV"),
    ("VLV-007", "valve", "Butterfly Valve 6 inch Wafer Type", "CI Body EPDM Seat PN10", "MAT-VLV"),
    ("VLV-008", "valve", "Safety Relief Valve 2 inch Flanged", "Set Pressure 10 bar", "MAT-VLV"),
    ("VLV-009", "valve", "Needle Valve 0.5 inch Screwed", "SS316 Body 6000 PSI", "MAT-VLV"),
    ("VLV-010", "valve", "Plug Valve 2 inch 150# Flanged", "CS Body Lubricated", "MAT-VLV"),
    ("VLV-011", "valve", "Gate Valve 6 inch 150# Flanged", "CS Body ASTM A216 WCB PN16", "MAT-VLV"),
    ("VLV-012", "valve", "Globe Valve 4 inch 300# Flanged", "CS Body Integral Seat", "MAT-VLV"),
    ("VLV-013", "valve", "Ball Valve 3 inch 150# Flanged", "SS304 Body Full Bore Trunnion", "MAT-VLV"),
    ("VLV-014", "valve", "Check Valve 2 inch 150# Flanged Dual Plate", "CS Body Retainerless", "MAT-VLV"),
    ("VLV-015", "valve", "Control Valve 3 inch Globe Type Pneumatic", "CS Body Fisher Type", "MAT-VLV"),
    ("VLV-016", "valve", "Solenoid Valve 0.5 inch 2 Way Normally Closed", "Brass Body 220V AC", "MAT-VLV"),
    ("VLV-017", "valve", "Pressure Reducing Valve 2 inch Flanged", "CS Body Pilot Operated", "MAT-VLV"),
    ("VLV-018", "valve", "Gate Valve 8 inch 300# Flanged", "CS Body ASTM A216 WCB PN40 Gear Operated", "MAT-VLV"),
    ("VLV-019", "valve", "Ball Valve 0.5 inch 2000# Threaded", "SS316 Body 2PC", "MAT-VLV"),
    ("VLV-020", "valve", "Butterfly Valve 8 inch Lug Type", "DI Body EPDM Seat PN16 Gear Op", "MAT-VLV"),

    # ── Pipes (20) ─────────────────────────────────────────────────────────────
    ("PIP-001", "pipe", "Seamless Carbon Steel Pipe 2 inch Sch40", "ASTM A106 Gr.B Length 6m", "MAT-PIP"),
    ("PIP-002", "pipe", "Seamless Carbon Steel Pipe 4 inch Sch80", "ASTM A106 Gr.B Length 6m", "MAT-PIP"),
    ("PIP-003", "pipe", "ERW Carbon Steel Pipe 3 inch Sch40", "IS 1239 Medium Class", "MAT-PIP"),
    ("PIP-004", "pipe", "SS304 Seamless Pipe 1 inch Sch10S", "ASTM A312 TP304", "MAT-PIP"),
    ("PIP-005", "pipe", "SS316 Seamless Pipe 2 inch Sch40S", "ASTM A312 TP316", "MAT-PIP"),
    ("PIP-006", "pipe", "GI Pipe 1.5 inch Medium Class", "IS 1239 Hot Dip Galvanized", "MAT-PIP"),
    ("PIP-007", "pipe", "Seamless Carbon Steel Pipe 6 inch Sch40", "ASTM A106 Gr.B BE", "MAT-PIP"),
    ("PIP-008", "pipe", "HDPE Pipe 4 inch PN10", "PE100 SDR17 Black", "MAT-PIP"),
    ("PIP-009", "pipe", "Copper Tube 15mm Type L", "ASTM B88 Hard Temper", "MAT-PIP"),
    ("PIP-010", "pipe", "Seamless CS Pipe 3 inch Sch160", "ASTM A106 Gr.B High Pressure", "MAT-PIP"),
    ("PIP-011", "pipe", "Seamless Carbon Steel Pipe 8 inch Sch40", "ASTM A106 Gr.B BE", "MAT-PIP"),
    ("PIP-012", "pipe", "ERW CS Pipe 2 inch Light Class", "IS 1239 Part 1", "MAT-PIP"),
    ("PIP-013", "pipe", "SS316L Seamless Pipe 1.5 inch Sch40S", "ASTM A312 TP316L", "MAT-PIP"),
    ("PIP-014", "pipe", "Alloy Steel Pipe 2 inch Sch40", "ASTM A335 P11 Seamless", "MAT-PIP"),
    ("PIP-015", "pipe", "GI Pipe 2 inch Heavy Class", "IS 1239 Hot Dip Galvanized", "MAT-PIP"),
    ("PIP-016", "pipe", "PVC Pipe 4 inch Class 1", "IS 4985 Ring Fit", "MAT-PIP"),
    ("PIP-017", "pipe", "Seamless CS Pipe 10 inch Sch40", "ASTM A106 Gr.B BE Length 6m", "MAT-PIP"),
    ("PIP-018", "pipe", "CS Pipe Nipple 1 inch x 100mm", "Sch80 Threaded Both Ends", "MAT-PIP"),
    ("PIP-019", "pipe", "Seamless CS Pipe 1.5 inch Sch80", "ASTM A106 Gr.B", "MAT-PIP"),
    ("PIP-020", "pipe", "DI Pipe 6 inch K9 Class", "IS 8329 Push On Joint", "MAT-PIP"),

    # ── Fasteners (25) ─────────────────────────────────────────────────────────
    ("FST-001", "bolt", "Hex Bolt M16x60 Grade 8.8", "IS 1364 Zinc Plated", "MAT-BLT"),
    ("FST-002", "bolt", "Hex Bolt M20x80 Grade 8.8", "IS 1364 Hot Dip Galvanized", "MAT-BLT"),
    ("FST-003", "bolt", "Stud Bolt M16x150 B7", "ASTM A193 with 2 Nuts A194 2H", "MAT-BLT"),
    ("FST-004", "bolt", "Hex Bolt M12x40 Grade 4.6", "IS 1364 Zinc Plated", "MAT-BLT"),
    ("FST-005", "bolt", "Socket Head Cap Screw M10x30", "Grade 12.9 Black Oxide", "MAT-BLT"),
    ("FST-006", "nut", "Hex Nut M16 Grade 8", "IS 1364 Zinc Plated", "MAT-NUT"),
    ("FST-007", "nut", "Hex Nut M20 Grade 8", "IS 1364 Hot Dip Galvanized", "MAT-NUT"),
    ("FST-008", "washer", "Flat Washer M16", "IS 2016 Zinc Plated", "MAT-WSH"),
    ("FST-009", "washer", "Spring Washer M16", "IS 3063 Zinc Plated", "MAT-WSH"),
    ("FST-010", "washer", "Flat Washer M20", "IS 2016 Hot Dip Galvanized", "MAT-WSH"),
    ("FST-011", "bolt", "Hex Bolt M24x100 Grade 8.8", "IS 1364 Plain", "MAT-BLT"),
    ("FST-012", "bolt", "Anchor Bolt M20x300", "IS 5624 Grade 4.6 with Nut and Washer", "MAT-BLT"),
    ("FST-013", "bolt", "U Bolt M12 for 2 inch Pipe", "IS 5624 Galvanized", "MAT-BLT"),
    ("FST-014", "bolt", "Stud Bolt M20x200 B7", "ASTM A193 with 2 Nuts A194 2H", "MAT-BLT"),
    ("FST-015", "bolt", "Hex Bolt M10x30 Grade 8.8", "DIN 933 Zinc Plated", "MAT-BLT"),
    ("FST-016", "nut", "Hex Nut M12 Grade 8", "IS 1364 Zinc Plated", "MAT-NUT"),
    ("FST-017", "nut", "Self Locking Nut M16", "Nylon Insert IS 6623", "MAT-NUT"),
    ("FST-018", "washer", "Spring Washer M20", "IS 3063 HDG", "MAT-WSH"),
    ("FST-019", "bolt", "Carriage Bolt M12x50 Grade 4.8", "DIN 603 Zinc Plated", "MAT-BLT"),
    ("FST-020", "bolt", "Eye Bolt M16 Forged", "IS 1367 Drop Forged", "MAT-BLT"),
    ("FST-021", "bolt", "T Bolt M16x80 Grade 8.8", "For T Slot", "MAT-BLT"),
    ("FST-022", "bolt", "Foundation Bolt M24x600 Grade 4.6", "IS 5624 with Nut Washer", "MAT-BLT"),
    ("FST-023", "nut", "Castle Nut M20", "IS 1364 Zinc Plated", "MAT-NUT"),
    ("FST-024", "washer", "Belleville Washer M16", "DIN 6796 Spring Steel", "MAT-WSH"),
    ("FST-025", "bolt", "Hex Bolt M16x80 Grade 10.9", "DIN 931 Black Oxide", "MAT-BLT"),

    # ── Cables (15) ────────────────────────────────────────────────────────────
    ("CAB-001", "cable", "PVC Insulated Cable 4 Core 2.5 sq mm", "IS 694 1.1kV Copper", "MAT-CAB"),
    ("CAB-002", "cable", "XLPE Power Cable 3.5 Core 95 sq mm", "IS 7098 11kV Aluminium Armoured", "MAT-CAB"),
    ("CAB-003", "cable", "Control Cable 10 Core 1.5 sq mm", "IS 1554 PVC 1.1kV Copper", "MAT-CAB"),
    ("CAB-004", "cable", "Instrumentation Cable 2 Pair 1.5 sq mm", "IS 1554 Screened PVC", "MAT-CAB"),
    ("CAB-005", "cable", "Armoured Cable 3.5 Core 240 sq mm", "IS 7098 33kV XLPE Aluminium", "MAT-CAB"),
    ("CAB-006", "cable", "Flexible Cable 3 Core 1 sq mm", "IS 694 PVC 300V", "MAT-CAB"),
    ("CAB-007", "cable", "Fire Resistant Cable 4 Core 6 sq mm", "IS 694 FR 1.1kV Copper", "MAT-CAB"),
    ("CAB-008", "cable", "XLPE Power Cable 3.5 Core 25 sq mm", "IS 7098 1.1kV Aluminium Armoured", "MAT-CAB"),
    ("CAB-009", "cable", "Welding Cable 70 sq mm", "IS 9857 Copper Flexible", "MAT-CAB"),
    ("CAB-010", "cable", "Coaxial Cable RG6", "75 Ohm CATV Grade", "MAT-CAB"),
    ("CAB-011", "cable", "PVC Insulated Cable 2 Core 4 sq mm", "IS 694 1.1kV Copper", "MAT-CAB"),
    ("CAB-012", "cable", "XLPE Power Cable 1 Core 400 sq mm", "IS 7098 33kV Aluminium", "MAT-CAB"),
    ("CAB-013", "cable", "Thermocouple Extension Cable Type K", "2 Core 1.5 sq mm PVC", "MAT-CAB"),
    ("CAB-014", "cable", "Telephone Cable 10 Pair 0.5mm", "IS 9733 PVC Armoured", "MAT-CAB"),
    ("CAB-015", "cable", "Control Cable 19 Core 2.5 sq mm", "IS 1554 PVC 1.1kV Copper Armoured", "MAT-CAB"),

    # ── Seals & Gaskets (15) ──────────────────────────────────────────────────
    ("SLG-001", "seal", "O Ring 25mm ID x 3mm CS Nitrile", "NBR 70 Shore A", "MAT-SLG"),
    ("SLG-002", "seal", "O Ring 50mm ID x 5mm CS Viton", "FKM 75 Shore A", "MAT-SLG"),
    ("SLG-003", "seal", "Spiral Wound Gasket 2 inch 150#", "SS304 with Graphite Filler", "MAT-GSK"),
    ("SLG-004", "seal", "Ring Joint Gasket R24 Oval", "SS316 for 2 inch 600#", "MAT-GSK"),
    ("SLG-005", "seal", "Compressed Asbestos Free Gasket 2 inch", "PN16 CAF Sheet 3mm Thick", "MAT-GSK"),
    ("SLG-006", "seal", "Mechanical Seal 35mm Cartridge Type", "SiC/SiC Viton for Pump", "MAT-SLG"),
    ("SLG-007", "seal", "Oil Seal 30x47x7 TC Type", "NBR Double Lip", "MAT-SLG"),
    ("SLG-008", "seal", "Gland Packing 10mm Graphite PTFE", "For Valve Stem", "MAT-PKG"),
    ("SLG-009", "seal", "Spiral Wound Gasket 4 inch 150#", "SS304 with Graphite Filler", "MAT-GSK"),
    ("SLG-010", "seal", "PTFE Sheet Gasket 2 inch PN16", "2mm Thick White", "MAT-GSK"),
    ("SLG-011", "seal", "O Ring 75mm ID x 5.3mm CS Viton", "FKM 75 Shore A High Temp", "MAT-SLG"),
    ("SLG-012", "seal", "Spiral Wound Gasket 6 inch 300#", "SS316 Graphite with CS Outer Ring", "MAT-GSK"),
    ("SLG-013", "seal", "Rubber Gasket 4 inch PN10", "EPDM Full Face 3mm", "MAT-GSK"),
    ("SLG-014", "seal", "V Packing Set 50mm", "PTFE Chevron for Hydraulic Cylinder", "MAT-PKG"),
    ("SLG-015", "seal", "Oil Seal 45x65x10 TC Type", "Viton Double Lip High Temp", "MAT-SLG"),

    # ── Filters (10) ──────────────────────────────────────────────────────────
    ("FLT-001", "filter", "Oil Filter Element 10 Micron", "Hydraulic Return Line Fiberglass", "MAT-FLT"),
    ("FLT-002", "filter", "Air Filter Panel Type 600x600x50", "G4 Class Washable Synthetic", "MAT-FLT"),
    ("FLT-003", "filter", "Fuel Filter Element Spin On", "10 Micron For Diesel Engine", "MAT-FLT"),
    ("FLT-004", "filter", "Y Strainer 2 inch 150# Flanged", "CS Body SS304 Screen 40 Mesh", "MAT-FLT"),
    ("FLT-005", "filter", "Basket Strainer 4 inch 150# Flanged", "CS Body SS304 Basket 80 Mesh", "MAT-FLT"),
    ("FLT-006", "filter", "HEPA Filter 600x600x150", "H13 Class 99.97% Efficiency", "MAT-FLT"),
    ("FLT-007", "filter", "Duplex Oil Filter 1 inch", "10 Micron SS Element Changeover", "MAT-FLT"),
    ("FLT-008", "filter", "Cartridge Filter 20 inch 5 Micron", "PP Wound Sediment Filter", "MAT-FLT"),
    ("FLT-009", "filter", "Lube Oil Filter Element", "25 Micron For Turbine", "MAT-FLT"),
    ("FLT-010", "filter", "Compressed Air Filter Element", "0.01 Micron Coalescing Type", "MAT-FLT"),

    # ── Lubricants (10) ───────────────────────────────────────────────────────
    ("LUB-001", "lubricant", "Hydraulic Oil ISO VG 46", "Anti Wear Type 20 Litre", "MAT-LUB"),
    ("LUB-002", "lubricant", "Turbine Oil ISO VG 32", "R&O Inhibited 200 Litre Drum", "MAT-LUB"),
    ("LUB-003", "lubricant", "Lithium Grease EP2", "NLGI Grade 2 Multi Purpose 18kg Pail", "MAT-LUB"),
    ("LUB-004", "lubricant", "Gear Oil ISO VG 220", "EP Type 20 Litre", "MAT-LUB"),
    ("LUB-005", "lubricant", "Transformer Oil IS 335", "Inhibited Grade 200 Litre Drum", "MAT-LUB"),
    ("LUB-006", "lubricant", "Compressor Oil ISO VG 68", "Synthetic PAO 20 Litre", "MAT-LUB"),
    ("LUB-007", "lubricant", "Silicone Grease", "High Temperature 500g Tube", "MAT-LUB"),
    ("LUB-008", "lubricant", "Chain Oil ISO VG 150", "High Tack 20 Litre", "MAT-LUB"),
    ("LUB-009", "lubricant", "Cutting Oil Soluble Type", "Water Miscible 20 Litre", "MAT-LUB"),
    ("LUB-010", "lubricant", "Molybdenum Disulphide Grease", "MoS2 Anti Seize 1kg Tin", "MAT-LUB"),

    # ── Pumps & Motors (15) ───────────────────────────────────────────────────
    ("PMP-001", "motor", "Centrifugal Pump 50x32 End Suction", "CS Body 15 m3/hr 30m Head 3 Phase 415V", "MAT-PMP"),
    ("PMP-002", "motor", "Gear Pump 1 inch", "CI Body 100 LPM 10 bar", "MAT-PMP"),
    ("PMP-003", "motor", "Submersible Pump 3 HP", "SS Body 10 m3/hr 50m Head 3Ph 415V", "MAT-PMP"),
    ("PMP-004", "motor", "Dosing Pump Diaphragm Type", "PVC Body 100 LPH 5 bar", "MAT-PMP"),
    ("PMP-005", "motor", "Vacuum Pump Rotary Vane", "50 m3/hr Cast Iron Body", "MAT-PMP"),
    ("PMP-006", "motor", "Induction Motor 5.5 kW 1440 RPM", "3 Phase 415V B3 Foot Mounted IE2", "MAT-MTR"),
    ("PMP-007", "motor", "Induction Motor 15 kW 1460 RPM", "3 Phase 415V B3 Foot Mounted IE3", "MAT-MTR"),
    ("PMP-008", "motor", "Induction Motor 37 kW 1480 RPM", "3 Phase 415V B3 Foot Mounted IE2", "MAT-MTR"),
    ("PMP-009", "motor", "Induction Motor 0.75 kW 1420 RPM", "3 Phase 415V B14 Flange IE2", "MAT-MTR"),
    ("PMP-010", "motor", "Gearbox Helical 7.5 kW Ratio 30:1", "Input 1440 RPM Output 48 RPM Foot", "MAT-GBX"),
    ("PMP-011", "motor", "Centrifugal Pump 80x50 End Suction", "CS Body 40 m3/hr 45m Head 3Ph 415V", "MAT-PMP"),
    ("PMP-012", "motor", "Induction Motor 2.2 kW 2880 RPM", "3 Phase 415V B3 Foot Mounted 2 Pole", "MAT-MTR"),
    ("PMP-013", "motor", "Screw Pump Progressive Cavity", "SS316 Rotor CI Stator 5 m3/hr", "MAT-PMP"),
    ("PMP-014", "motor", "Boiler Feed Pump Multistage", "CS Body 10 m3/hr 150m Head 3Ph 415V", "MAT-PMP"),
    ("PMP-015", "motor", "Induction Motor 110 kW 1485 RPM", "3 Phase 415V B3 Foot TEFC IE3", "MAT-MTR"),

    # ── Couplings & Fittings (20) ─────────────────────────────────────────────
    ("FIT-001", "coupling", "Slip On Flange 2 inch 150# RF", "ASTM A105 Carbon Steel", "MAT-FLG"),
    ("FIT-002", "coupling", "Weld Neck Flange 4 inch 300# RF", "ASTM A105 Carbon Steel", "MAT-FLG"),
    ("FIT-003", "coupling", "Blind Flange 2 inch 150# RF", "ASTM A105 Carbon Steel", "MAT-FLG"),
    ("FIT-004", "coupling", "Elbow 90 Deg 2 inch Sch40 BW", "ASTM A234 WPB Long Radius", "MAT-ELB"),
    ("FIT-005", "coupling", "Elbow 45 Deg 2 inch Sch40 BW", "ASTM A234 WPB", "MAT-ELB"),
    ("FIT-006", "coupling", "Tee Equal 2 inch Sch40 BW", "ASTM A234 WPB", "MAT-TEE"),
    ("FIT-007", "coupling", "Reducer Con 3x2 inch Sch40 BW", "ASTM A234 WPB", "MAT-RED"),
    ("FIT-008", "coupling", "Coupling Half 2 inch 3000# SW", "ASTM A105 Forged CS", "MAT-CPL"),
    ("FIT-009", "coupling", "Union 1 inch 3000# SW", "ASTM A105 Forged CS", "MAT-UNI"),
    ("FIT-010", "coupling", "Nipple 1 inch x 100mm Sch80", "ASTM A106 Gr.B Threaded", "MAT-NIP"),
    ("FIT-011", "coupling", "Slip On Flange 4 inch 150# RF", "ASTM A105 CS", "MAT-FLG"),
    ("FIT-012", "coupling", "Weld Neck Flange 6 inch 150# RF", "ASTM A105 CS", "MAT-FLG"),
    ("FIT-013", "coupling", "Elbow 90 Deg 4 inch Sch40 BW", "ASTM A234 WPB LR", "MAT-ELB"),
    ("FIT-014", "coupling", "Tee Reducing 4x2 inch Sch40 BW", "ASTM A234 WPB", "MAT-TEE"),
    ("FIT-015", "coupling", "Cap 2 inch Sch40 BW", "ASTM A234 WPB", "MAT-CAP"),
    ("FIT-016", "coupling", "Stub End 2 inch Sch40", "ASTM A234 WPB Type A", "MAT-STB"),
    ("FIT-017", "coupling", "Jaw Coupling L100", "Spider Insert Flexible", "MAT-CPL"),
    ("FIT-018", "coupling", "Pin Bush Coupling Size 5", "CI Flange Rubber Bush", "MAT-CPL"),
    ("FIT-019", "coupling", "Weld Neck Flange 2 inch 300# RF", "ASTM A105 CS Sch40", "MAT-FLG"),
    ("FIT-020", "coupling", "Lap Joint Flange 2 inch 150# RF", "ASTM A105 CS", "MAT-FLG"),

    # ── Electrical Switches (15) ──────────────────────────────────────────────
    ("SWT-001", "switch", "MCCB 100A 3P 25kA", "Schneider EasyPact 415V", "MAT-SWT"),
    ("SWT-002", "switch", "MCCB 250A 3P 36kA", "ABB Tmax 415V", "MAT-SWT"),
    ("SWT-003", "switch", "MCB 16A 3P C Curve", "Schneider Acti9 10kA", "MAT-SWT"),
    ("SWT-004", "switch", "MCB 32A 3P C Curve", "Legrand DX3 10kA", "MAT-SWT"),
    ("SWT-005", "switch", "Contactor 3P 25A AC3", "Schneider LC1D 220V Coil", "MAT-SWT"),
    ("SWT-006", "switch", "Overload Relay 9-13A", "Schneider LRD Thermal", "MAT-SWT"),
    ("SWT-007", "switch", "Push Button NO Green Flush", "Schneider XB4 22mm", "MAT-SWT"),
    ("SWT-008", "switch", "Selector Switch 2 Position Maintained", "Schneider XB4 22mm", "MAT-SWT"),
    ("SWT-009", "switch", "Limit Switch Roller Lever", "Schneider XCKJ 240V 3A", "MAT-SWT"),
    ("SWT-010", "switch", "Proximity Switch Inductive M18", "NPN NO 8mm Range 24VDC", "MAT-SWT"),
    ("SWT-011", "switch", "MCCB 400A 3P 50kA", "Siemens 3VA 415V", "MAT-SWT"),
    ("SWT-012", "switch", "Contactor 3P 65A AC3", "ABB AF65 220V Coil", "MAT-SWT"),
    ("SWT-013", "switch", "Star Delta Starter 15 kW", "Schneider 3Ph 415V DOL to SD", "MAT-SWT"),
    ("SWT-014", "switch", "VFD 7.5 kW 3 Phase", "ABB ACS580 415V IP21", "MAT-SWT"),
    ("SWT-015", "switch", "Soft Starter 22 kW", "Siemens 3RW40 415V", "MAT-SWT"),

    # ── Plates & Structural (15) ──────────────────────────────────────────────
    ("PLT-001", "plate", "MS Plate 10mm Thick", "IS 2062 Gr.E250A 1250x2500mm", "MAT-PLT"),
    ("PLT-002", "plate", "MS Plate 16mm Thick", "IS 2062 Gr.E250A 1500x6000mm", "MAT-PLT"),
    ("PLT-003", "plate", "SS304 Sheet 2mm Thick", "ASTM A240 2B Finish 1220x2440mm", "MAT-PLT"),
    ("PLT-004", "plate", "SS316 Sheet 3mm Thick", "ASTM A240 2B Finish 1220x2440mm", "MAT-PLT"),
    ("PLT-005", "plate", "Chequered Plate 6mm MS", "IS 3502 1250x2500mm", "MAT-PLT"),
    ("PLT-006", "plate", "MS Flat Bar 50x6mm", "IS 2062 Gr.E250A 6m Length", "MAT-PLT"),
    ("PLT-007", "plate", "MS Angle 50x50x5mm", "IS 2062 Gr.E250A 6m Length", "MAT-PLT"),
    ("PLT-008", "plate", "MS Channel ISMC 100", "IS 2062 Gr.E250A 6m Length", "MAT-PLT"),
    ("PLT-009", "plate", "MS Beam ISMB 200", "IS 2062 Gr.E250A 6m Length", "MAT-PLT"),
    ("PLT-010", "plate", "MS Round Bar 25mm Dia", "IS 2062 Gr.E250A 6m Length", "MAT-PLT"),
    ("PLT-011", "plate", "MS Plate 25mm Thick", "IS 2062 Gr.E250A 2000x6000mm", "MAT-PLT"),
    ("PLT-012", "plate", "SS304 Flat Bar 40x5mm", "ASTM A276 6m Length", "MAT-PLT"),
    ("PLT-013", "plate", "MS Angle 75x75x6mm", "IS 2062 Gr.E250A 6m Length", "MAT-PLT"),
    ("PLT-014", "plate", "GI Sheet 1mm Thick", "IS 277 1220x2440mm Corrugated", "MAT-PLT"),
    ("PLT-015", "plate", "Aluminium Sheet 2mm Thick", "IS 737 1220x2440mm", "MAT-PLT"),
]

# ── Variation rules ───────────────────────────────────────────────────────────

def _abbreviate(text: str) -> str:
    """Apply random CPSE-style abbreviations."""
    abbrevs = [
        ("Carbon Steel", "CS"), ("Stainless Steel", "SS"),
        ("Galvanized Iron", "GI"), ("Cast Iron", "CI"),
        ("Mild Steel", "MS"), ("Ductile Iron", "DI"),
        ("Flanged", "Flgd"), ("Threaded", "Thrd"),
        ("Seamless", "SMLS"), ("Welded", "Weld."),
        ("Aluminium", "Al"), ("Copper", "Cu"),
        ("Square", "Sq"), ("Diameter", "Dia"),
        ("Length", "Len"), ("Millimeter", "mm"),
        ("Centimeter", "cm"), ("Kilogram", "Kg"),
        ("Mounted", "Mtd"), ("Operated", "Op"),
    ]
    for full, short in abbrevs:
        if full.lower() in text.lower() and random.random() < 0.5:
            text = re.sub(re.escape(full), short, text, flags=re.IGNORECASE)
    return text


def _swap_units(text: str) -> str:
    """Randomly change unit styles: '2 inch' ↔ '50mm', 'DN50' etc."""
    # Only do simple format swaps to avoid breaking semantics
    if random.random() < 0.4:
        text = re.sub(r'(\d+)\s*mm', r'\1 millimeter', text)
    if random.random() < 0.3:
        text = re.sub(r'(\d+)\s*inch', r'\1"', text)
    if random.random() < 0.3:
        text = re.sub(r'(\d+\.?\d*)\s*kW', r'\1 KW', text, flags=re.IGNORECASE)
    return text


def _reorder_words(text: str) -> str:
    """Randomly reorder segments separated by spaces (preserving numeric groups)."""
    if random.random() < 0.3:
        parts = text.split()
        if len(parts) > 3:
            # Swap two random non-adjacent segments
            i, j = sorted(random.sample(range(len(parts)), 2))
            parts[i], parts[j] = parts[j], parts[i]
            return " ".join(parts)
    return text


def _light_typo(text: str) -> str:
    """Introduce 0-2 character-level typos."""
    if random.random() < 0.25 and len(text) > 10:
        idx = random.randint(2, len(text) - 3)
        c = text[idx]
        if c.isalpha():
            # Swap adjacent
            text = text[:idx] + text[idx + 1] + text[idx] + text[idx + 2:]
    if random.random() < 0.15 and len(text) > 15:
        idx = random.randint(5, len(text) - 5)
        if text[idx].isalpha():
            text = text[:idx] + text[idx + 1:]  # deletion
    return text


def _vary_code(code_prefix: str, cpse: str, idx: int) -> str:
    """Generate CPSE-style material codes."""
    formats = [
        f"{cpse}-{code_prefix}-{idx:04d}",
        f"{code_prefix}/{cpse}/{idx:05d}",
        f"{cpse}{idx:06d}",
        f"M-{cpse[:2]}-{idx:04d}",
        f"{code_prefix.replace('MAT-', '')}-{idx:03d}-{cpse}",
    ]
    return random.choice(formats)


def generate_dataset(
    n_rows: int = 2500,
    seed: int = 42,
) -> Tuple[List[Dict], Dict[str, str]]:
    """
    Generate n_rows of synthetic material data with ground truth.

    Returns:
        materials: list of dicts with keys (id, code, desc, specs, cpse)
        ground_truth: dict mapping material id -> base_material_id
    """
    random.seed(seed)
    materials: List[Dict] = []
    ground_truth: Dict[str, str] = {}

    n_base = len(BASE_MATERIALS)
    # Each base material gets roughly n_rows / n_base variants
    variants_per_base = max(1, n_rows // n_base)
    remainder = n_rows - (variants_per_base * n_base)

    row_id = 0
    for base_idx, (base_id, category, desc, specs, code_prefix) in enumerate(BASE_MATERIALS):
        n_variants = variants_per_base + (1 if base_idx < remainder else 0)

        for v in range(n_variants):
            cpse_name, sector = random.choice(CPSES)

            # Apply random variations
            v_desc = desc
            v_specs = specs

            # Randomly apply 1-3 variation types
            transforms = random.sample(
                [_abbreviate, _swap_units, _reorder_words, _light_typo],
                k=random.randint(1, 3)
            )
            for fn in transforms:
                v_desc = fn(v_desc)
                v_specs = fn(v_specs)

            # Generate CPSE-style code
            v_code = _vary_code(code_prefix, cpse_name, row_id)

            mat_id = f"MAT-{row_id:05d}"
            materials.append({
                "id": mat_id,
                "code": v_code,
                "desc": v_desc,
                "specs": v_specs,
                "cpse": cpse_name,
            })
            ground_truth[mat_id] = base_id
            row_id += 1

    # Shuffle to remove ordering bias
    combined = list(zip(materials, [ground_truth[m["id"]] for m in materials]))
    random.shuffle(combined)
    materials = [c[0] for c in combined]
    ground_truth = {m["id"]: gt for m, gt in zip(materials, [c[1] for c in combined])}

    return materials, ground_truth


def main():
    parser = argparse.ArgumentParser(description="Generate synthetic material benchmark data")
    parser.add_argument("--rows", type=int, default=2500, help="Number of rows to generate")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for reproducibility")
    parser.add_argument("--output", type=str, default="benchmark_data.json", help="Output materials JSON file")
    parser.add_argument("--truth", type=str, default="ground_truth.json", help="Output ground truth JSON file")
    args = parser.parse_args()

    materials, ground_truth = generate_dataset(n_rows=args.rows, seed=args.seed)

    with open(args.output, "w") as f:
        json.dump(materials, f, indent=2, ensure_ascii=False)

    with open(args.truth, "w") as f:
        json.dump(ground_truth, f, indent=2, ensure_ascii=False)

    # Summary
    cpse_counts = {}
    for m in materials:
        cpse_counts[m["cpse"]] = cpse_counts.get(m["cpse"], 0) + 1

    print(f"Generated {len(materials)} materials across {len(cpse_counts)} CPSEs:")
    for cpse, count in sorted(cpse_counts.items()):
        print(f"  {cpse}: {count} rows")
    print(f"Unique base materials: {len(set(ground_truth.values()))}")
    print(f"Output: {args.output}, {args.truth}")


if __name__ == "__main__":
    main()
