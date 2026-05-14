# -*- coding: utf-8 -*-
"""
Nodo NEEDS_HUMAN — handoff a operador humano.
"""

from __future__ import annotations

from ..templating import render


def needs_human_node(state, config):
    return {
        "last_outbound": render("needs_human"),
        "current_step": "NEEDS_HUMAN",
        "needs_human": True,
    }
