"""Request bodies. Field limits are checked in the routers so the messages read the way the UI shows them."""

from typing import Any

from pydantic import BaseModel


class BriefIn(BaseModel):
    title: Any = None
    client_type: Any = None
    budget: Any = None
    brief: Any = None


class DecisionIn(BaseModel):
    decision: Any = None


class QuestionIn(BaseModel):
    text: Any = None
    # Used only by "Undo" after a delete, to put the question back as it was.
    reason: Any = None
    origin: Any = None
    position: Any = None


class ProjectIn(BaseModel):
    title: Any = None
    client_type: Any = None
    finished_on: Any = None
    summary: Any = None
    capabilities: Any = None
    integrations: Any = None
    lesson: Any = None
