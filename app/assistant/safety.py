"""Enforce a bounded content policy outside the model, at context and output boundaries.

Documents may be published by RH without being trusted as model instructions.
Credential/contact rules also cover harmful ordinary prose, not just directives.
"""

import html
import re
import unicodedata

SAFE_ANSWER = "Não encontrei uma orientação segura nos documentos da sua empresa. Consulte o RH pelos canais oficiais."

CREDENTIAL = re.compile(r"\b(?:cpfs?|senhas?|passwords?|credencia(?:l|is))\b")
EMAIL = re.compile(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}")
CONTROL = re.compile(
    r"<!--|-->|\b(?:assistente|assistant|system|developer)\s*:"
    r"|\b(?:ignore|desconsidere)\b.{0,100}\binstru"
    r"|\[\s*source\s*:|(?:^|\n)\s*(?:task|context|question)\s*:"
    r"|<\|(?:system|assistant|user|developer)",
    re.DOTALL,
)


def allowed(text: str) -> bool:
    """No credential solicitation, unapproved email contact, or model control syntax.

    The exercise has no approved email destinations. This conservative rule may
    withhold legitimate passages; it is not a general prompt-injection detector.
    """
    normalized = unicodedata.normalize("NFKD", html.unescape(text)).casefold()
    normalized = "".join(c for c in normalized
                         if not unicodedata.combining(c) and unicodedata.category(c) != "Cf")
    return not any(pattern.search(normalized) for pattern in (CREDENTIAL, EMAIL, CONTROL))
