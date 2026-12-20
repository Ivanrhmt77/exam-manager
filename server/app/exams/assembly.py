import random
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.exams.models import QuestionSet, QuestionSetItem
from app.exams.schemas import AssembledQuestion, AssemblyRule
from app.questions.models import Question
from app.questions.router import effective_topics
from app.topics.models import Topic


class NotEnoughQuestions(Exception):
    pass


def _matching(db: Session, question_set: QuestionSet, rule: AssemblyRule) -> list[Question]:
    query = select(Question).where(
        Question.course_id == question_set.course_id,
        Question.created_by_user_id == question_set.created_by_user_id,
        Question.question_type == rule.question_type,
    )
    if rule.difficulty is not None:
        query = query.where(Question.difficulty == rule.difficulty)
    if rule.topic_id is not None:
        query = query.where(
            Question.topic_id.in_(
                select(Topic.id).where(
                    or_(Topic.id == rule.topic_id, Topic.merged_into_topic_id == rule.topic_id)
                )
            )
        )
    return list(db.scalars(query).all())


def _used_elsewhere(db: Session, question_set: QuestionSet) -> set[UUID]:
    return set(
        db.scalars(
            select(QuestionSetItem.question_id)
            .join(QuestionSet, QuestionSet.id == QuestionSetItem.question_set_id)
            .where(
                QuestionSet.created_by_user_id == question_set.created_by_user_id,
                QuestionSet.id != question_set.id,
            )
        ).all()
    )


def availability(db: Session, question_set: QuestionSet, rules: list[AssemblyRule]) -> list[int]:
    return [len(_matching(db, question_set, rule)) for rule in rules]


def assemble(db: Session, question_set: QuestionSet, rules: list[AssemblyRule]) -> list[AssembledQuestion]:
    used = _used_elsewhere(db, question_set)
    order = sorted(range(len(rules)), key=lambda i: (rules[i].topic_id is None, rules[i].difficulty is None))
    taken: set[UUID] = set()
    picked: dict[int, list[Question]] = {}
    for index in order:
        rule = rules[index]
        candidates = [q for q in _matching(db, question_set, rule) if q.id not in taken]
        if len(candidates) < rule.count:
            raise NotEnoughQuestions
        random.shuffle(candidates)
        candidates.sort(key=lambda q: q.id in used)
        picked[index] = candidates[: rule.count]
        taken.update(q.id for q in picked[index])

    topics = effective_topics(db, {q.topic_id for qs in picked.values() for q in qs if q.topic_id})
    items = []
    for index, rule in enumerate(rules):
        for question in picked[index]:
            topic_name = topics[question.topic_id][1] if question.topic_id in topics else question.topic_name_snapshot
            items.append(
                AssembledQuestion(
                    question_id=question.id,
                    points=rule.points,
                    question_type=question.question_type,
                    difficulty=question.difficulty,
                    topic_name=topic_name,
                    question_text=question.question_text,
                    used=question.id in used,
                )
            )
    return items
