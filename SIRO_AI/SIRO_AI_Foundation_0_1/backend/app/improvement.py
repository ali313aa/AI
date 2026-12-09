"""Safe, approval-gated self-improvement planner for SIRO AI.

This module creates recommendations from user feedback. It deliberately does
not execute generated code, edit source files, change permissions, or deploy.
"""
from .database import feedback_summary, add_proposal


def analyze_and_propose():
    summary = feedback_summary(100)
    items = summary["items"]
    if not items:
        return {
            "message": "لا توجد ملاحظات كافية بعد. اجمع تقييماً من الاستخدام قبل اقتراح تغييرات.",
            "proposal_id": None,
            "feedback_count": 0,
        }

    low = [item for item in items if item["rating"] <= 2]
    comments = [item["comment"].strip() for item in items if item["comment"].strip()]

    if low:
        title = "تحسين جودة الاستجابات"
        rationale = (
            f"تم رصد {len(low)} تقييمات منخفضة من أصل {len(items)} تقييمات "
            f"(المتوسط {summary['average_rating']}/5). يلزم تحليل الحالات ومقارنتها باختبارات مرجعية."
        )
        suggested = (
            "إنشاء مجموعة اختبارات للحالات التي حصلت على تقييم منخفض، وتصنيف أسباب الإخفاق، "
            "ثم تحسين تعليمات النظام أو اختيار النموذج أو استرجاع المعرفة. لا يُدمج أي تعديل "
            "قبل اجتياز الاختبارات وعدم تراجع الأداء في المهام الأخرى."
        )
    elif comments:
        title = "تحسينات مقترحة من ملاحظات الاستخدام"
        rationale = (
            f"المتوسط الحالي {summary['average_rating']}/5. توجد ملاحظات نصية تحتاج إلى مراجعة "
            "وتحويلها إلى اختبارات قابلة للقياس."
        )
        suggested = (
            "راجع الملاحظات يدوياً، حوّل كل مطلب متكرر إلى اختبار قبول، ثم اقترح تغييرات صغيرة "
            "ومحددة. اختبر كل تغيير في بيئة معزولة قبل اعتماده."
        )
    else:
        title = "توسيع اختبارات الجودة"
        rationale = "التقييمات إيجابية، لكن لا توجد تعليقات تشرح فرص التحسين."
        suggested = (
            "أضف اختبارات تغطي الدقة، الالتزام باللغة المطلوبة، زمن الاستجابة، والتعامل مع "
            "المدخلات غير الواضحة. اجمع نتائج فعلية قبل تعديل السلوك."
        )

    proposal_id = add_proposal(title, rationale, suggested)
    return {
        "message": "تم إنشاء مقترح تطوير للمراجعة. لم يتم تعديل ملفات النظام أو نشر أي تغيير.",
        "proposal_id": proposal_id,
        "feedback_count": len(items),
        "average_rating": summary["average_rating"],
    }
