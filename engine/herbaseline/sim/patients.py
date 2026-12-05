"""The four simulated patients in the demo ward. All values are synthetic and labeled Simulated."""
from __future__ import annotations

import datetime as dt
from typing import Any

from .generator import Condition, SimPatient, at, load_shape, logistic_ramp, shape_value

SIM_START = "2026-11-08"
SIM_END = "2026-12-05"


def _infection_severity():
    shp = load_shape("sepsis_shape")

    def sev(h: float, signal: str) -> float:
        if shp and signal in shp.get("signals", {}):
            return shape_value(shp["signals"][signal], h, shp.get("span_hours", 72))
        if shp and "hr" in shp.get("signals", {}):
            return shape_value(shp["signals"]["hr"], h, shp.get("span_hours", 72))
        return logistic_ramp(h, 36, 10)
    return sev, ("PhysioNet/CinC 2019 sepsis cohort, mean pre-onset trajectory" if shp else "parametric logistic ramp")


def build_sim_patients() -> list[dict[str, Any]]:
    inf_sev, inf_src = _infection_severity()
    pts: list[dict[str, Any]] = []

    # S-01 mastitis building over 3 days, day 9 postpartum on Dec 1
    pts.append({
        "sim": SimPatient(
            id="S-01", seed=101, start=SIM_START, end=SIM_END,
            base={"hr": 67, "hrv": 42, "resp": 15.8, "temp": 34.7, "spo2": 96.5, "steps": 3200, "pulse_prob": 0.17},
            conditions=[Condition("infection", at("2026-11-28", "06:00"),
                                  {"hr": 12, "temp": 1.15, "resp": 2.4, "hrv_frac": -0.38, "spo2": -0.6, "steps_frac": -0.3},
                                  inf_sev, treated_at=at("2026-11-30", "13:00"), recovery_half_life_h=26, shape_source=inf_src)]),
        "meta": {
            "story": "Breast infection pattern building over 3 days",
            "condition": "infection",
            "delivered": "2026-11-22",
            "vignette": {"age": 29, "delivery": "Vaginal birth at 39 weeks, first baby", "feeding": "Breastfeeding",
                         "risk_factors": ["Cracked nipple noted at day 6 visit", "Missed feeds on day 6 and 7"],
                         "summary": "Went home on day 2. Band worn since 36 weeks, so her baseline covers late pregnancy and the first week home."},
        },
        "accept": {"quiet": ("2026-11-14", "2026-11-28"), "levels": {"2026-11-29": 1, "2026-11-30": 2}, "pattern": {"2026-11-30": "infection"}},
        "scripted": [
            {"t": at("2026-11-30", "08:05"), "type": "checkin", "kind": "infection",
             "answers": {"breast_pain": True, "breast_red": True, "fever_chills": True, "aches": True, "uterine": False, "wound": False}},
        ],
        "care": [
            {"t": at("2026-11-30", "08:40"), "type": "care_ack", "text": "Care team called her. Same-day visit booked."},
            {"t": at("2026-11-30", "13:00"), "type": "care_note", "text": "Seen in clinic. Treatment started by her clinician; feeding support arranged."},
            {"t": at("2026-12-03", "09:00"), "type": "care_resolved", "text": "Follow-up call: feeling better. Back to routine monitoring."},
        ],
        "key_moments": [
            {"label": "Before anything shows", "t": at("2026-11-28", "09:00")},
            {"label": "Watch: first night off baseline", "t": at("2026-11-29", "07:30")},
            {"label": "Check-in sent to her phone", "t": at("2026-11-30", "07:20")},
            {"label": "Routed to care team", "t": at("2026-11-30", "08:10")},
            {"label": "Recovering", "t": at("2026-12-03", "10:00")},
        ],
    })

    # S-02 postpartum preeclampsia, day 5 on Dec 1
    pts.append({
        "sim": SimPatient(
            id="S-02", seed=202, start=SIM_START, end=SIM_END,
            base={"hr": 70, "hrv": 38, "resp": 16.2, "temp": 34.8, "spo2": 96.2, "steps": 2400, "pulse_prob": 0.2},
            conditions=[Condition("hypertensive", at("2026-11-28", "12:00"),
                                  {"pulse_prob": 0.62, "hrv_frac": -0.1, "hr": -1.0},
                                  lambda h, s: logistic_ramp(h, 30, 9), treated_at=at("2026-12-01", "12:00"),
                                  recovery_half_life_h=40)]),
        "meta": {
            "story": "Postpartum high blood pressure pattern, day 5",
            "condition": "hypertensive",
            "delivered": "2026-11-26",
            "vignette": {"age": 34, "delivery": "Cesarean birth at 38 weeks", "feeding": "Combination feeding",
                         "risk_factors": ["Gestational hypertension in the third trimester", "Blood pressure was normal at discharge on day 3"],
                         "summary": "Postpartum preeclampsia can appear days to weeks after birth, often after discharge with normal readings. Band worn since 34 weeks."},
        },
        "accept": {"quiet": ("2026-11-14", "2026-11-29"), "levels": {"2026-11-30": 1, "2026-12-01": 2}, "pattern": {"2026-11-30": "pulse_watch", "2026-12-01": "hypertensive"}},
        "scripted": [
            {"t": at("2026-12-01", "07:50"), "type": "checkin", "kind": "hypertensive",
             "answers": {"headache": True, "vision": False, "swelling": True, "upper_pain": False}},
            {"t": at("2026-12-01", "08:02"), "type": "cuff", "systolic": 152, "diastolic": 96, "heart_rate": 74},
            {"t": at("2026-12-01", "08:09"), "type": "cuff", "systolic": 164, "diastolic": 108, "heart_rate": 76},
        ],
        "care": [
            {"t": at("2026-12-01", "08:15"), "type": "care_ack", "text": "Care team called her. Sent for urgent assessment."},
            {"t": at("2026-12-01", "12:00"), "type": "care_note", "text": "Assessed in obstetric triage. Treatment started by her clinician."},
            {"t": at("2026-12-04", "10:00"), "type": "care_resolved", "text": "Home with a blood pressure plan and daily cuff readings."},
        ],
        "key_moments": [
            {"label": "Quiet", "t": at("2026-11-29", "09:00")},
            {"label": "Watch: pulse-shape screen positive once", "t": at("2026-11-30", "07:30")},
            {"label": "Cuff reading requested", "t": at("2026-12-01", "07:20")},
            {"label": "First reading in", "t": at("2026-12-01", "08:04")},
            {"label": "Severe range: call now", "t": at("2026-12-01", "08:10")},
        ],
    })

    # S-03 delayed hemorrhage, day 11 on Dec 1
    pts.append({
        "sim": SimPatient(
            id="S-03", seed=303, start=SIM_START, end=SIM_END,
            base={"hr": 64, "hrv": 48, "resp": 15.2, "temp": 34.6, "spo2": 97.0, "steps": 4000, "pulse_prob": 0.15},
            conditions=[Condition("hemorrhage", at("2026-12-01", "09:00"),
                                  {"hr": 30, "amp_frac": -0.48, "hrv_frac": -0.3, "resp": 2.0, "steps_frac": -0.6},
                                  lambda h, s: min(1.0, (h / 5.5)) ** 1.2, treated_at=at("2026-12-01", "15:40"),
                                  recovery_half_life_h=9)]),
        "meta": {
            "story": "Delayed bleeding pattern, day 11",
            "condition": "hemorrhage",
            "delivered": "2026-11-20",
            "vignette": {"age": 31, "delivery": "Vaginal birth at 40 weeks, second baby", "feeding": "Breastfeeding",
                         "risk_factors": ["Placenta removed manually at delivery", "Bleeding had settled by day 7"],
                         "summary": "Secondary postpartum hemorrhage happens between 24 hours and 12 weeks after birth, usually at home."},
        },
        "accept": {"quiet": ("2026-11-14", "2026-12-01"), "intraday_on": "2026-12-01"},
        "scripted_relative": [   # minutes after the intraday flag
            {"after_min": 8, "type": "checkin", "kind": "hemorrhage", "answers": {"bleeding_heavy": True, "dizzy": True, "racing": True}},
            {"after_min": 13, "type": "cuff", "systolic": 104, "diastolic": 62, "heart_rate": 112},
            {"after_min": 18, "type": "cuff", "systolic": 100, "diastolic": 60, "heart_rate": 116},
        ],
        "care_relative": [
            {"after_min": 22, "type": "care_ack", "text": "Care team called her. Emergency assessment arranged."},
            {"after_min": 90, "type": "care_note", "text": "Assessed in the emergency department. Treated by the obstetric team."},
            {"after_min": 60 * 44, "type": "care_resolved", "text": "Discharged home. Back to routine monitoring."},
        ],
        "key_moments_relative": [
            {"label": "Morning: quiet", "at": ("2026-12-01", "08:30")},
            {"label": "Pattern flagged", "after_min": 1},
            {"label": "Shock index over 1: call now", "after_min": 19},
        ],
    })

    # S-04 heart failure trend, weeks 3 to 5
    pts.append({
        "sim": SimPatient(
            id="S-04", seed=404, start=SIM_START, end=SIM_END,
            base={"hr": 68, "hrv": 40, "resp": 16.0, "temp": 34.7, "spo2": 96.6, "steps": 3800, "pulse_prob": 0.22},
            conditions=[Condition("heart_failure", at("2026-11-21", "00:00"),
                                  {"hr": 9, "resp": 2.4, "spo2": -2.2, "hrv_frac": -0.25, "steps_frac": -0.5},
                                  lambda h, s: min(1.0, h / (12 * 24)), treated_at=at("2026-12-01", "12:00"),
                                  recovery_half_life_h=96)]),
        "meta": {
            "story": "Slow upward heart rate and breathing trend, week 4",
            "condition": "heart_failure",
            "delivered": "2026-11-03",
            "vignette": {"age": 37, "delivery": "Cesarean birth of twins at 36 weeks", "feeding": "Formula feeding",
                         "risk_factors": ["Twin pregnancy", "Age over 35", "Preeclampsia in pregnancy"],
                         "summary": "Peripartum cardiomyopathy symptoms (breathlessness, swelling, tiredness) are easy to mistake for normal newborn exhaustion."},
        },
        "accept": {"quiet": ("2026-11-14", "2026-11-22"), "first_level2_pattern": "general",
                   "kind_by": {"heart_failure": ("2026-11-27", "2026-11-30")}},
        "scripted_by_kind": {
            "general": {"after_min": 50, "answers": {"unwell": False, "sleep_short": True, "pain": False}},
            "heart_failure": {"after_min": 45, "answers": {"orthopnea": True, "swelling_legs": True, "weight_gain": False, "cough": True}},
        },
        "care_after_kind": {"heart_failure": [
            {"after_min": 80, "type": "care_ack", "text": "Care team called her. Same-day review booked."},
            {"after_min": 60 * 28, "type": "care_note", "text": "Reviewed in clinic. Referred to cardiology by her clinician."},
            {"after_min": 60 * 24 * 4, "type": "care_resolved", "text": "Under cardiology follow-up. Monitoring continues."},
        ]},
        "moments_by_kind": {"general": "First check-in: general questions", "heart_failure": "Trend continues: targeted check-in"},
    })
    return pts
