/* ============================================================
   RapidResQ — Mock Data
   In production this comes from the dispatch API / Firestore.
   ============================================================ */

/* ---------- Home services (grid) ---------- */
const SERVICES = [
  { id: "medical",  name: "Ambulance",    tag: "Medical",     icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE", units: 4, eta: "~6 min",  desc: "ambulance" },
  { id: "fire",     name: "Fire",         tag: "Fire & rescue", icon: "i-fire",  fg: "#F97316", bg: "#FFF1E6", units: 2, eta: "~8 min",  desc: "fire & rescue" },
  { id: "police",   name: "Police",       tag: "Security",    icon: "i-police",  fg: "#2563EB", bg: "#EAF1FE", units: 6, eta: "~4 min",  desc: "police" },
  { id: "water",    name: "Water Rescue", tag: "Boats & divers", icon: "i-rescue", fg: "#0891B2", bg: "#E3F5FA", units: 2, eta: "~10 min", desc: "water rescue" },
  { id: "health",   name: "Health",       tag: "Epidemic",    icon: "i-alert",   fg: "#7C3AED", bg: "#F1EAFE", units: 3, eta: "~12 min", desc: "public health" },
  { id: "disaster", name: "Disaster",     tag: "NDRF · SDRF", icon: "i-siren",   fg: "#B45309", bg: "#FEF4E2", units: 1, eta: "~15 min", desc: "disaster response" },
];

/* ---------- Ambulance fleet (recommendation targets for Medical) ---------- */
const AMBULANCE_TYPES = [
  { id: "bls", name: "Basic Life Support (BLS)", icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE",
    desc: "Essential pre-hospital care for stable patients who need monitoring on the way.",
    gear: ["Oxygen cylinder", "Stretcher", "Certified EMT"], units: 4, eta: "~6 min" },
  { id: "als", name: "Advanced Life Support (ALS)", icon: "i-zap", fg: "#2563EB", bg: "#EAF1FE",
    desc: "Critical care on the move — paramedics who can intervene, not just transport.",
    gear: ["Defibrillator", "Airway & IV kit", "Paramedic team"], units: 3, eta: "~7 min" },
  { id: "icu", name: "ICU Ambulance", icon: "i-pulse", fg: "#7C3AED", bg: "#F1EAFE",
    desc: "A mobile intensive-care unit with an on-board doctor.",
    gear: ["Ventilator", "Infusion pumps", "ICU doctor + nurse"], units: 2, eta: "~9 min" },
  { id: "cardiac", name: "Cardiac Ambulance", icon: "i-cardiac", fg: "#E11D2E", bg: "#FDECEE",
    desc: "Specialised cardiac care with ECG and defibrillation from the first minute.",
    gear: ["Defibrillator / AED", "12-lead ECG", "Cardiac paramedic"], units: 2, eta: "~8 min" },
  { id: "neonatal", name: "Neonatal Ambulance", icon: "i-stroller", fg: "#DB2777", bg: "#FDEAF3",
    desc: "Purpose-built for newborns, with an incubator and NICU team on board.",
    gear: ["Transport incubator", "Neonatal ventilator", "NICU nurse"], units: 1, eta: "~12 min" },
  { id: "oxygen", name: "Oxygen Ambulance", icon: "i-o2", fg: "#0D9488", bg: "#E5F6F4",
    desc: "Continuous high-flow oxygen therapy throughout the journey.",
    gear: ["High-capacity O₂", "Nebuliser", "Pulse oximeter"], units: 3, eta: "~8 min" },
  { id: "transport", name: "Patient Transport Ambulance", icon: "i-bed", fg: "#B45309", bg: "#FEF4E2",
    desc: "Comfortable, planned transport when it isn't an emergency.",
    gear: ["Stretcher & wheelchair", "First-aid kit", "Attendant"], units: 5, eta: "~15 min" },
  { id: "mortuary", name: "Mortuary Vehicle", icon: "i-van", fg: "#475569", bg: "#EEF2F7",
    desc: "Dignified, hygienic transport of the deceased with documentation support.",
    gear: ["Freezer box", "Mortuary stretcher", "Sanitisation kit"], units: 2, eta: "~20 min" },
];

/* ---------- Fire response units ---------- */
const FIRE_UNITS = [
  { id: "watertender", name: "Water Tender", icon: "i-drop", fg: "#2563EB", bg: "#EAF1FE",
    desc: "The workhorse of structural firefighting.", gear: ["10,000 L water", "High-pressure hoses", "6 firefighters"], units: 3, eta: "~7 min" },
  { id: "foamtender", name: "Foam Tender", icon: "i-drop", fg: "#0D9488", bg: "#E5F6F4",
    desc: "Smothers fuel, chemical and electrical fires water can't touch.", gear: ["Foam concentrate", "Dry chemical agents", "Fuel-fire kit"], units: 2, eta: "~9 min" },
  { id: "rescuetender", name: "Rescue Tender", icon: "i-siren", fg: "#E11D2E", bg: "#FDECEE",
    desc: "Firefighting plus search & rescue in one crew.", gear: ["Hydraulic cutters", "Lifting bags", "Search cameras"], units: 2, eta: "~8 min" },
  { id: "ladder", name: "Hydraulic Ladder Truck", icon: "i-van", fg: "#B45309", bg: "#FEF4E2",
    desc: "Elevated rescue and water attack for tall buildings.", gear: ["42 m ladder", "Rescue cage", "Elevated monitor"], units: 1, eta: "~11 min" },
  { id: "hazmat", name: "Hazmat Vehicle", icon: "i-alert", fg: "#7C3AED", bg: "#F1EAFE",
    desc: "Specialist crew for chemical, gas and toxic incidents.", gear: ["Gas-tight suits", "Detection meters", "Decon shower"], units: 1, eta: "~13 min" },
];

/* ---------- Water rescue units ---------- */
const WATER_UNITS = [
  { id: "boat", name: "Rescue Boat", icon: "i-nav", fg: "#2563EB", bg: "#EAF1FE",
    desc: "Fast on-water response for rescues and recoveries.", gear: ["Rigid inflatable", "Throw bags", "Life jackets"], units: 2, eta: "~9 min" },
  { id: "dive", name: "Diving Team", icon: "i-rescue", fg: "#0891B2", bg: "#E3F5FA",
    desc: "Certified rescue divers for underwater search.", gear: ["Scuba sets", "Sonar", "Underwater comms"], units: 1, eta: "~12 min" },
  { id: "flood", name: "Flood Rescue Unit", icon: "i-drop", fg: "#7C3AED", bg: "#F1EAFE",
    desc: "High-clearance evacuation for flooded areas.", gear: ["High-clearance truck", "Inflatables", "Rescue ropes"], units: 2, eta: "~14 min" },
  { id: "sdrfndrf", name: "SDRF / NDRF Team", icon: "i-shieldcheck", fg: "#16A34A", bg: "#E8F7EE",
    desc: "State & national disaster forces for large-scale water emergencies.", gear: ["Multi-agency crew", "Heavy rescue gear", "Relief supplies"], units: 1, eta: "~18 min" },
];

/* ---------- Public health units ---------- */
const HEALTH_UNITS = [
  { id: "mrt", name: "Medical Response Team", icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE",
    desc: "Doctors and nurses deployed to the site.", gear: ["Field medical kits", "Mobile lab", "Triage supplies"], units: 2, eta: "~12 min" },
  { id: "phd", name: "Public Health Department", icon: "i-shieldcheck", fg: "#2563EB", bg: "#EAF1FE",
    desc: "Official response with testing and containment authority.", gear: ["Epidemiology unit", "Testing kits", "Containment powers"], units: 1, eta: "~20 min" },
  { id: "iso", name: "Isolation Support Team", icon: "i-alert", fg: "#7C3AED", bg: "#F1EAFE",
    desc: "Safe isolation, PPE and protected patient movement.", gear: ["PPE stock", "Isolation transport", "Monitoring"], units: 1, eta: "~16 min" },
];

/* ---------- Disaster units ---------- */
const DISASTER_UNITS = [
  { id: "drt", name: "Disaster Response Team", icon: "i-alert", fg: "#B45309", bg: "#FEF4E2",
    desc: "Local multi-role crew for assessment and first response.", gear: ["Debris tools", "Comms unit", "First-aid"], units: 2, eta: "~12 min" },
  { id: "ndrf", name: "NDRF", icon: "i-shieldcheck", fg: "#16A34A", bg: "#E8F7EE",
    desc: "National Disaster Response Force — heavy urban search & rescue.", gear: ["USAR teams", "Concrete cutters", "Canine squads"], units: 1, eta: "~20 min" },
  { id: "sdrf", name: "SDRF", icon: "i-shieldcheck", fg: "#2563EB", bg: "#EAF1FE",
    desc: "State Disaster Response Force with regional assets.", gear: ["State teams", "Boats", "Earthmovers"], units: 1, eta: "~16 min" },
  { id: "rescueteam", name: "Rescue Team", icon: "i-siren", fg: "#E11D2E", bg: "#FDECEE",
    desc: "Technical extrication specialists.", gear: ["Hydraulic tools", "Lifting bags", "Stretchers"], units: 2, eta: "~10 min" },
  { id: "medteam", name: "Medical Team", icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE",
    desc: "Mass-casualty triage and treatment.", gear: ["Triage kits", "Multiple ambulances", "Field hospital"], units: 2, eta: "~9 min" },
  { id: "firebrigade", name: "Fire Brigade", icon: "i-fire", fg: "#F97316", bg: "#FFF1E6",
    desc: "Fire suppression with hazmat capability.", gear: ["Pumps", "Hazmat gear", "Aerial support"], units: 2, eta: "~8 min" },
];

/* ---------- Triage flows: emergency type → recommended unit + why ---------- */
const FLOWS = {
  medical: {
    question: "Select medical emergency type",
    subtitle: "We'll instantly match the right ambulance for the situation.",
    recLabel: "Recommended ambulance",
    units: AMBULANCE_TYPES,
    types: [
      { name: "Heart Attack",        rec: "cardiac",  why: "Defibrillator, 12-lead ECG and clot-busting drugs on board — the first 60 minutes decide the outcome." },
      { name: "Stroke",              rec: "als",      why: "Paramedics manage airway and blood pressure en route and pre-alert the stroke unit for rapid imaging." },
      { name: "Road Accident",       rec: "als",      why: "Trauma kit, spinal immobilisation and IV fluids for crash injuries." },
      { name: "Heavy Bleeding",      rec: "als",      why: "IV fluids, haemorrhage-control dressings and a paramedic to keep blood pressure stable." },
      { name: "Pregnancy Emergency", rec: "neonatal", why: "Carries a transport incubator and neonatal team — protects both mother and baby if delivery happens en route." },
      { name: "Breathing Difficulty", rec: "oxygen",  why: "High-flow oxygen with nebuliser and continuous SpO₂ monitoring the whole way." },
      { name: "High Fever",          rec: "bls",      why: "Stable patients need monitoring and quick transport, not intensive intervention." },
      { name: "Poisoning",           rec: "icu",      why: "Airway control, ventilator and infusion pumps ready in case of rapid deterioration." },
      { name: "Burn Injury",         rec: "als",      why: "Sterile burn dressings, fluid resuscitation and pain management en route." },
      { name: "Child Emergency",     rec: "als",      why: "Paediatric-capable paramedic team with child-sized airway and dosing kits." },
      { name: "Elderly Emergency",   rec: "bls",      why: "Gentle handling, vitals monitoring and oxygen on standby for older patients." },
      { name: "Unconscious Person",  rec: "als",      why: "Unknown cause needs airway management, cardiac monitoring and glucose testing." },
      { name: "Other Medical Emergency", rec: "bls",  why: "A certified EMT will assess on arrival and escalate to ALS instantly if needed." },
    ],
  },
  fire: {
    question: "What type of fire emergency is it?",
    subtitle: "Different fires need very different machines — we'll send the right one.",
    recLabel: "Recommended fire unit",
    units: FIRE_UNITS,
    types: [
      { name: "House Fire",        rec: "watertender", why: "High-capacity water supply and hoses are ideal for residential structure fires." },
      { name: "Apartment Fire",    rec: "watertender", why: "Water tender with standpipe support covers multi-family buildings." },
      { name: "Building Fire",     rec: "rescuetender", why: "Combines firefighting with search & rescue for occupied commercial buildings." },
      { name: "High-Rise Fire",    rec: "ladder",      why: "A 42 m hydraulic ladder reaches upper floors for rescue and elevated water attack." },
      { name: "Factory Fire",      rec: "foamtender",  why: "Foam blankets fuel and machinery fires that plain water would spread." },
      { name: "Chemical Fire",     rec: "hazmat",      why: "Specialised suppression agents and gas-tight suits for chemical hazards." },
      { name: "Electrical Fire",   rec: "foamtender",  why: "Non-conductive foam and dry agents — water conducts electricity." },
      { name: "Vehicle Fire",      rec: "foamtender",  why: "Foam smothers fuel-fed fires and prevents the tank from re-igniting." },
      { name: "Forest Fire",       rec: "watertender", why: "Maximum water capacity plus portable pumps for open terrain." },
      { name: "LPG / Gas Leakage", rec: "hazmat",      why: "Gas detection, leak sealing and vapour suppression before anything ignites." },
      { name: "Explosion",         rec: "rescuetender", why: "Cutting, lifting and shoring gear to reach people trapped in debris." },
      { name: "Petrol Pump Fire",  rec: "foamtender",  why: "Only foam can safely blanket large fuel-surface fires." },
      { name: "Warehouse Fire",    rec: "watertender", why: "Sustained high-volume water attack for large storage fires." },
      { name: "Other Fire Emergency", rec: "rescuetender", why: "A multi-role crew that can assess on-site and call in specialist units." },
    ],
  },
  water: {
    question: "Select water emergency type",
    subtitle: "We'll dispatch the right boats, divers or flood teams.",
    recLabel: "Recommended rescue unit",
    units: WATER_UNITS,
    types: [
      { name: "River Rescue",       rec: "boat",  why: "Fast shallow-draft boat with throw lines and life jackets for moving water." },
      { name: "Flood Rescue",       rec: "flood", why: "High-clearance vehicles, inflatable boats and mass-evacuation gear." },
      { name: "Drowning",           rec: "dive",  why: "Certified rescue divers with sonar and underwater search equipment." },
      { name: "Boat Accident",      rec: "boat",  why: "Rapid on-water response with capacity for multiple casualties." },
      { name: "Waterfall Accident", rec: "dive",  why: "Swift-water divers trained for turbulent, rocky conditions." },
      { name: "Dam Emergency",      rec: "sdrfndrf", why: "Large-scale state and national teams coordinate dam-related evacuations." },
      { name: "Lake Rescue",        rec: "boat",  why: "Patrol boat with divers on standby for open-water incidents." },
      { name: "Other Water Emergency", rec: "sdrfndrf", why: "Specialist disaster teams equipped for unusual water emergencies." },
    ],
  },
  health: {
    question: "Select health emergency",
    subtitle: "Public-health incidents get an official, coordinated response.",
    recLabel: "Recommended response",
    units: HEALTH_UNITS,
    types: [
      { name: "Disease Outbreak",     rec: "phd", why: "Epidemiologists trace, test and contain the source officially." },
      { name: "Food Poisoning",       rec: "mrt", why: "Rapid medical assessment and treatment for everyone affected." },
      { name: "Mass Infection",       rec: "iso", why: "Sets up isolation, PPE supply and safe patient movement at scale." },
      { name: "Virus Spread",         rec: "iso", why: "Containment protocols and protected transport limit further spread." },
      { name: "Quarantine Support",   rec: "iso", why: "Manages supplies, monitoring and safe logistics for quarantined homes." },
      { name: "Vaccination Assistance", rec: "phd", why: "Organises vaccine supply, cold chain and certified vaccinators." },
      { name: "Medical Camp",         rec: "mrt", why: "Doctors, nurses and field equipment for on-site community care." },
      { name: "Community Health Emergency", rec: "mrt", why: "A mobile team triages and treats at community scale." },
    ],
  },
  disaster: {
    question: "Select disaster type",
    subtitle: "We'll alert the right force — local, state or national.",
    recLabel: "Recommended force",
    units: DISASTER_UNITS,
    types: [
      { name: "Earthquake",         rec: "ndrf",   why: "Urban search-and-rescue with concrete cutters and sniffer dogs." },
      { name: "Flood",              rec: "sdrf",   why: "State teams with boats and swift-water rescue capability." },
      { name: "Cyclone",            rec: "ndrf",   why: "Pre-positioned national teams for evacuation and mass shelter." },
      { name: "Building Collapse",  rec: "ndrf",   why: "Heavy lifting, shoring and life-detection equipment." },
      { name: "Landslide",          rec: "sdrf",   why: "Earth-moving support and mountain-rescue trained personnel." },
      { name: "Storm",              rec: "drt",    why: "Clears debris, restores access and treats injuries locally." },
      { name: "Industrial Disaster", rec: "firebrigade", why: "Hazmat-capable brigade controls fires, leaks and toxic releases." },
      { name: "Train Accident",     rec: "rescueteam", why: "Hydraulic cutters and spreaders to free trapped passengers." },
      { name: "Major Road Accident", rec: "medteam", why: "Multiple ambulances and on-scene triage for mass casualties." },
      { name: "Other Disaster",     rec: "drt",    why: "A coordinated multi-agency team assesses and responds." },
    ],
  },
};

/* ---------- Responders (assigned after dispatch) ---------- */
const RESPONDERS = {
  medical:  { initials: "RS", name: "Dr. Rhea Sharma",   org: "City Medical Response", vno: "KA 05 AE 4421", vtype: "ALS Ambulance",  rating: "4.9" },
  fire:     { initials: "JT", name: "Stn. Off. Jai Thakur", org: "Bayview Fire Stn 12", vno: "KA 04 F 7712", vtype: "Water Tender",   rating: "4.8" },
  police:   { initials: "MO", name: "Off. Meera Oberoi", org: "Bayview PD",            vno: "KA 03 P 2210",  vtype: "Patrol SUV",     rating: "4.9" },
  water:    { initials: "AN", name: "Lt. Arjun Nair",    org: "Coastal Rescue",        vno: "CR-BOAT 108",   vtype: "Rescue Boat",    rating: "5.0" },
  health:   { initials: "SI", name: "Dr. Sara Iyer",     org: "District Health Unit",  vno: "KA 01 G 5566",  vtype: "Response Van",   rating: "4.8" },
  disaster: { initials: "RV", name: "Team Lead R. Verma", org: "NDRF 3rd Battalion",   vno: "NDRF-3B 021",   vtype: "Rescue Truck",   rating: "5.0" },
};

/* ---------- Life Saver onboarding ---------- */
const LS_PARTNERS = [
  { name: "Ambulance Owner", icon: "i-medical" },
  { name: "Hospital", icon: "i-plus" },
  { name: "Fire Brigade", icon: "i-fire" },
  { name: "Water Rescue Team", icon: "i-rescue" },
  { name: "NGO", icon: "i-heart" },
  { name: "Disaster Response Org", icon: "i-alert" },
  { name: "Certified Volunteer", icon: "i-user" },
];

/* ============================================================
   PROVIDER REGISTRATION — verified service-provider onboarding
   Drives the 12-step "I respond to emergencies" flow.
   ============================================================ */

/* ---------- Step 1 · Roles ---------- */
const PROVIDER_ROLES = [
  { id: "amb-owner",   name: "Ambulance Owner",       tag: "Fleet operator",        icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE", vehicle: true },
  { id: "amb-driver",  name: "Ambulance Driver",      tag: "On-road responder",     icon: "i-car",     fg: "#E11D2E", bg: "#FDECEE", vehicle: true },
  { id: "hospital",    name: "Hospital",              tag: "Facility / ER",         icon: "i-plus",    fg: "#2563EB", bg: "#EAF1FE", vehicle: false },
  { id: "fire",        name: "Fire Brigade",          tag: "Fire & rescue",         icon: "i-fire",    fg: "#F97316", bg: "#FFF1E6", vehicle: true },
  { id: "water",       name: "Water Rescue Team",     tag: "Boats & divers",        icon: "i-rescue",  fg: "#0891B2", bg: "#E3F5FA", vehicle: true },
  { id: "disaster",    name: "Disaster Response Team", tag: "NDRF · SDRF",          icon: "i-alert",   fg: "#B45309", bg: "#FEF4E2", vehicle: true },
  { id: "ngo",         name: "NGO",                   tag: "Relief & support",      icon: "i-heart",   fg: "#DB2777", bg: "#FDEAF3", vehicle: false },
  { id: "volunteer",   name: "Certified Volunteer",   tag: "Trained first-aider",   icon: "i-user",    fg: "#7C3AED", bg: "#F1EAFE", vehicle: false },
  { id: "bloodbank",   name: "Blood Bank",            tag: "Donation & supply",     icon: "i-drop",    fg: "#E11D2E", bg: "#FDECEE", vehicle: false },
  { id: "civil",       name: "Civil Defence Team",    tag: "Community safety",      icon: "i-shieldcheck", fg: "#16A34A", bg: "#E8F7EE", vehicle: true },
];

/* ---------- Step 2 · Gender options ---------- */
const GENDER_OPTIONS = ["Male", "Female", "Other", "Prefer not to say"];

/* ---------- Step 3 · Identity documents ---------- */
const IDENTITY_DOCS = [
  { id: "aadhaar", name: "Aadhaar Card",        hint: "Front & back · PDF or photo", icon: "i-doc",    optional: false },
  { id: "pan",     name: "PAN Card",            hint: "Clear photo of the card",     icon: "i-doc",    optional: false },
  { id: "govid",   name: "Government ID",       hint: "Voter ID / Passport / DL",    icon: "i-shieldcheck", optional: false },
  { id: "selfie",  name: "Selfie for Face Verification", hint: "Live selfie · matches your ID", icon: "i-camera", optional: false },
  { id: "police",  name: "Police Verification Certificate", hint: "Recommended · speeds up approval", icon: "i-police", optional: true },
];

/* ---------- Step 4 · Professional certificates ---------- */
const PRO_DOCS = [
  { id: "training", name: "Emergency Training Certificate", hint: "Disaster / rescue training", icon: "i-doc", optional: false },
  { id: "cpr",      name: "CPR / First Aid Certificate",    hint: "Valid certification",        icon: "i-heart", optional: false },
  { id: "license",  name: "Medical License",                hint: "If applicable to your role",  icon: "i-shieldcheck", optional: true },
];

/* ---------- Step 5 · Service categories (grouped, multi-select) ---------- */
const SERVICE_CATEGORIES = [
  { group: "Medical", icon: "i-medical", items: [
    "Basic Life Support Ambulance", "Advanced Life Support Ambulance", "ICU Ambulance",
    "Cardiac Ambulance", "Neonatal Ambulance", "Oxygen Ambulance", "Patient Transport", "Mortuary Vehicle",
  ]},
  { group: "Fire", icon: "i-fire", items: [
    "Water Tender", "Foam Tender", "Rescue Tender", "Hydraulic Ladder Truck", "Hazmat Vehicle",
  ]},
  { group: "Water Rescue", icon: "i-rescue", items: [
    "Rescue Boat", "Diving Team", "Flood Rescue Unit",
  ]},
  { group: "Disaster Response", icon: "i-alert", items: [
    "Search & Rescue", "Medical Relief", "Relief Distribution", "Volunteer Team",
  ]},
];

/* ---------- Step 6 · Vehicle ---------- */
const VEHICLE_TYPES = ["Ambulance", "Fire Tender", "Rescue Boat", "Rescue Truck", "Utility Van", "Other"];
const VEHICLE_DOCS = [
  { id: "rc",      name: "RC (Registration Certificate)", hint: "Vehicle RC book", icon: "i-doc" },
  { id: "ins",     name: "Insurance",                     hint: "Valid policy",    icon: "i-shieldcheck" },
  { id: "fitness", name: "Fitness Certificate",           hint: "Road-worthiness", icon: "i-check" },
  { id: "poll",    name: "Pollution Certificate",         hint: "PUC certificate", icon: "i-doc" },
];

/* ---------- Step 7 · Equipment (per category, multi-select) ---------- */
const EQUIPMENT_GROUPS = [
  { group: "Ambulance", icon: "i-medical", items: [
    "Oxygen Cylinder", "Ventilator", "Defibrillator", "ECG Monitor",
    "Stretcher", "Wheelchair", "Suction Machine", "Emergency Medicines",
  ]},
  { group: "Fire Brigade", icon: "i-fire", items: [
    "Water Tank", "Foam System", "Rescue Ladder", "Hydraulic Cutter",
    "Fire Extinguishers", "Rescue Rope", "Thermal Camera",
  ]},
  { group: "Water Rescue", icon: "i-rescue", items: [
    "Rescue Boat", "Life Jackets", "Rescue Tube", "Diving Kit", "Rescue Rope", "First Aid Kit",
  ]},
];

/* ---------- Step 8 · Photo uploads ---------- */
const PHOTO_SLOTS = [
  { id: "profile",   name: "Profile Photo",   optional: false },
  { id: "v-front",   name: "Vehicle Front",   optional: false },
  { id: "v-back",    name: "Vehicle Back",    optional: false },
  { id: "v-left",    name: "Left Side",       optional: false },
  { id: "v-right",   name: "Right Side",      optional: false },
  { id: "interior",  name: "Interior",        optional: false },
  { id: "equipment", name: "Equipment Photos", optional: false },
  { id: "plate",     name: "Number Plate",    optional: false },
  { id: "logo",      name: "Organization Logo", optional: true },
];

/* ---------- Step 9 · Permissions ---------- */
const PERMISSIONS = [
  { id: "gps",    name: "GPS / Precise Location", sub: "Match you to nearby emergencies",       icon: "i-pin" },
  { id: "bg",     name: "Background Location",    sub: "Stay dispatchable while the app is closed", icon: "i-nav" },
  { id: "camera", name: "Camera",                 sub: "Scan documents & verify on scene",       icon: "i-camera" },
  { id: "notify", name: "Notifications",          sub: "Never miss an incoming dispatch",        icon: "i-bell" },
];

/* ---------- Step 10 · Availability ---------- */
const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/* ---------- Step 12 · Terms ---------- */
const TERMS = [
  "I confirm that all submitted information is correct.",
  "I agree to RapidResQ Terms & Conditions.",
  "I agree to share my live location only while I am online.",
];

/* ---------- Provider dashboard capabilities (post-verification) ---------- */
const PROVIDER_CAPABILITIES = [
  { icon: "i-siren",       title: "Go Online / Offline",       sub: "Control when you receive dispatches" },
  { icon: "i-bell",        title: "Nearby Emergency Requests", sub: "Real-time alerts around you" },
  { icon: "i-check",       title: "Accept or Reject",          sub: "Respond on your terms" },
  { icon: "i-nav",         title: "Live Navigation",           sub: "Turn-by-turn to the scene" },
  { icon: "i-pin",         title: "Track Current Requests",    sub: "Live status of active jobs" },
  { icon: "i-shieldcheck", title: "Complete Service",          sub: "File reports & close jobs" },
  { icon: "i-clock",       title: "Request History",           sub: "Every response, logged" },
  { icon: "i-user",        title: "Manage Profile",            sub: "Keep your details current" },
  { icon: "i-gear",        title: "Update Availability",       sub: "Days, hours & radius" },
  { icon: "i-star",        title: "Ratings & Reviews",         sub: "See citizen feedback" },
  { icon: "i-wallet",      title: "View Earnings",             sub: "If applicable to your role" },
  { icon: "i-msg",         title: "Contact Support",           sub: "24×7 help from RapidResQ" },
];

/* ---------- Lists ---------- */
const ACTIVITY = [
  { icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE", title: "Ambulance · Heart attack", sub: "221 Harbor Ave · Cardiac Ambulance · arrived in 5:12", time: "Today, 9:12 AM", tag: "live",   tagText: "ACTIVE" },
  { icon: "i-fire",    fg: "#F97316", bg: "#FFF1E6", title: "Fire · LPG gas leakage", sub: "Marina Blvd · Hazmat unit dispatched", time: "Jun 24", tag: "done", tagText: "RESOLVED" },
  { icon: "i-police",  fg: "#2563EB", bg: "#EAF1FE", title: "Police assistance", sub: "Marina Blvd · noise disturbance report", time: "Jun 18", tag: "done", tagText: "RESOLVED" },
  { icon: "i-rescue",  fg: "#0891B2", bg: "#E3F5FA", title: "Water rescue · Boat accident", sub: "San Pedro Bay · Rescue Boat CR-108", time: "Jun 09", tag: "done", tagText: "RESOLVED" },
  { icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE", title: "Ambulance request", sub: "Cancelled before dispatch", time: "May 30", tag: "cancel", tagText: "CANCELLED" },
];

const ALERTS = [
  { icon: "i-siren",  fg: "#E11D2E", bg: "#FDECEE", title: "Responder en route", sub: "KA 05 AE 4421 accepted your request and is 1.8 km away.", time: "2 min ago", unread: true },
  { icon: "i-alert",  fg: "#F59E0B", bg: "#FEF4E2", title: "Weather warning · Bayview", sub: "Heavy rainfall expected 6–9 PM. Coastal roads may flood.", time: "1 hr ago", unread: true },
  { icon: "i-shieldcheck", fg: "#16A34A", bg: "#E8F7EE", title: "Medical ID up to date", sub: "Your emergency profile was verified successfully.", time: "Yesterday", unread: false },
  { icon: "i-user",   fg: "#2563EB", bg: "#EAF1FE", title: "Ishaan added as trusted contact", sub: "He'll be notified automatically when you trigger SOS.", time: "Mon", unread: false },
];

const PDASH_RECENT = [
  { icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE", title: "Cardiac emergency", sub: "Harbor Ave · responded in 4:02", time: "8:40 AM", tag: "done", tagText: "COMPLETED" },
  { icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE", title: "Road accident · 2 injured", sub: "Marina Blvd × 5th · handover to ER", time: "7:15 AM", tag: "done", tagText: "COMPLETED" },
  { icon: "i-medical", fg: "#E11D2E", bg: "#FDECEE", title: "Fall injury, elderly", sub: "Pier St 14 · on-site treatment", time: "Yesterday", tag: "done", tagText: "COMPLETED" },
];
