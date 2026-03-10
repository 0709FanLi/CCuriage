"""Script generation endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth_dependencies import get_current_user
from api.dependencies import get_db_session
from db.models.user import User
from schemas.medeo import MedeoEnvelope
from schemas.script import GenerateScriptRequest, ScriptPromptPublic, ScriptPromptUpdateRequest
from services.script_service import script_service

router = APIRouter()


@router.post('/generate', response_model=MedeoEnvelope)
async def generate_script(
    payload: GenerateScriptRequest,
    model: str | None = Query(default=None),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> MedeoEnvelope:
    """Generate a short-video script.

    If model is not provided, backend will try Gemini (high thinking) first,
    then fallback to DeepSeek.
    """

    resp = await script_service.generate(
        session=session,
        request=payload,
        model=model,
        user_id=int(user.id),
    )
    return MedeoEnvelope(code=200, message='success', data=resp.model_dump())


@router.get('/prompt', response_model=MedeoEnvelope)
async def get_script_prompt(
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> MedeoEnvelope:
    prompt = await script_service.get_effective_prompt_template(
        session=session,
        user_id=int(user.id),
    )
    return MedeoEnvelope(code=200, message='success', data=ScriptPromptPublic(prompt=prompt).model_dump())


@router.put('/prompt', response_model=MedeoEnvelope)
async def update_script_prompt(
    payload: ScriptPromptUpdateRequest,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> MedeoEnvelope:
    prompt = await script_service.update_prompt_template(
        session=session,
        user_id=int(user.id),
        prompt=payload.prompt,
    )
    await session.commit()
    return MedeoEnvelope(code=200, message='success', data=ScriptPromptPublic(prompt=prompt).model_dump())

