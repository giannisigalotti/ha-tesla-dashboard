"""The position history with a real recorder."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant_custom_component.components.recorder.common import (
    async_wait_recording_done,
)

from custom_components.tesla_dashboard.track import async_backfill

HOME = (41.9000, 12.5000)


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(
    recorder_mock: object, enable_custom_integrations: None
) -> None:
    """The recorder has to start before Home Assistant."""


async def test_backfill_after_the_last_point(hass: HomeAssistant, freezer) -> None:
    """Only the recorded positions after the last point kept are imported."""
    tracker = "device_tracker.someone"
    for north in (0, 100, 200):
        hass.states.async_set(
            tracker,
            "not_home",
            {"latitude": HOME[0] + north / 111_195, "longitude": HOME[1]},
        )
        await hass.async_block_till_done()
        freezer.tick(timedelta(minutes=2))
    await async_wait_recording_done(hass)

    everything = await async_backfill(hass, tracker, 1)
    assert len(everything) == 3
    assert await async_backfill(hass, tracker, 1, everything[0]) == everything[1:]
    assert await async_backfill(hass, tracker, 1, everything[-1]) == []
