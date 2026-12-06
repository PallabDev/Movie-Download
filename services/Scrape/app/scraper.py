import asyncio
import base64
import codecs
import json
import os
import re
import time
import unicodedata
import urllib.parse
from typing import Any, Dict, List, Optional, Set, Tuple
from bs4 import BeautifulSoup
from curl_cffi.requests import AsyncSession

DEFAULT_BASE_DOMAIN = "https://hdhub4u.ms"
LANDING_PAGE_URL = "https://hdhub4u.bi/"
MODLIST_PORTAL_URL = "https://modlist.in"
VEGAMOVIES_BASE_DOMAIN = "https://vegamoviess.foo"
SEARCH_BACKEND_URL = "https://search.pingora.fyi/collections/post/documents/search"
DEFAULT_IMPERSONATE = "chrome124"
DEFAULT_TIMEOUT = 25

HOST_ENDPOINTS = [
    "https://h4.suncdn.org/host/",
    "https://points.topapii.com/host/",
    "https://ml.theapii.org/host/",
    "https://dns.pingora.fyi/v2/host",
    "https://cdn.hub4u.cloud/host/",
]

# In-memory caches
_cached_active_domain: Optional[str] = None
_cached_modlist_mirrors: Optional[Dict[str, str]] = None
_availability_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}
_recent_feed_cache: Dict[str, Tuple[float, List[Dict[str, str]]]] = {}

AVAILABILITY_FOUND_TTL = 1800.0
AVAILABILITY_MISS_TTL = 600.0
RECENT_FEED_TTL = 900.0


def _safe_response_json(res: Any, default: Any = None) -> Any:
    try:
        text = (res.text or "").lstrip("\ufeff").strip()
        if not text:
            return default
        return json.loads(text)
    except Exception:
        return default


def _rot13(s: str) -> str:
    return codecs.decode(s, "rot_13")

def _is_homepage_url(url: str) -> bool:
    """Returns True if the URL points to a bare site root/homepage rather than a file or gateway path."""
    if not url:
        return True
    try:
        parsed = urllib.parse.urlparse(url.strip())
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            return True
        return parsed.path in ("", "/") and not parsed.query
    except Exception:
        return True


def _decode_greenmotors_payload(payload: str, quiet: bool = False) -> Optional[str]:
    def _b64_decode(val: str) -> bytes:
        clean = val.strip()
        clean += "=" * (-len(clean) % 4)
        try:
            return base64.b64decode(clean)
        except Exception:
            return base64.urlsafe_b64decode(clean)

    try:
        d1 = _b64_decode(payload).decode("utf-8")
        d2 = _b64_decode(d1).decode("utf-8")
        d3 = _rot13(d2)
        d4 = _b64_decode(d3).decode("utf-8")
        data = json.loads(d4)
        if isinstance(data, dict) and "o" in data:
            target = _b64_decode(data["o"]).decode("utf-8").strip()
            # Filter out screenshot image hosts and bare site homepages
            if any(img_host in target.lower() for img_host in ["extraimage.", "imgbb.", "postimg.", "pixhost.", "imagebam."]):
                return None
            if _is_homepage_url(target):
                return None
            return target
    except Exception as e:
        if not quiet:
            print(f"[GREENMOTORS DECODE ERROR]: {e}")
    return None


class CloudflareScraper:
    """
    Multi-source AI-assisted scraping & direct download resolution engine:
    1. Multi-Source Scraping:
       - Source 1: HDHub4u (hdhub4u.bi -> dynamic active mirror)
       - Source 2: Modlist.in Directory (UHDMovies, MoviesMod, MoviesLeech, AnimeFlix)
       - Source 3: Vegamovies (vegamoviess.foo)
       - Custom Admin Sources
    2. Dynamic Domain Discovery & Mirror Routing
    3. AI Metadata Normalization & Quality Categorization
    4. 0s Intermediate Redirect Bypasser (HubCloud, HBLinks, ModPro, UnblockedGames, NexDrive, FastDL, V-Cloud)
    5. Direct High-Speed Download Resolver (Cloudflare R2, Google CDN, Fast CDN, Pixeldrain)
    """

    _ai_metadata_cache: Dict[str, Dict[str, Any]] = {}

    @staticmethod
    def _get_browser_headers(referer: Optional[str] = None) -> Dict[str, str]:
        headers = {
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Cache-Control": "no-cache",
            "Pragma": "no-cache",
            "Sec-Ch-Ua": '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
            "Sec-Ch-Ua-Mobile": "?0",
            "Sec-Ch-Ua-Platform": '"Windows"',
            "Sec-Fetch-Dest": "document",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "none",
            "Sec-Fetch-User": "?1",
            "Upgrade-Insecure-Requests": "1",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        }
        if referer:
            headers["Referer"] = referer
            parsed = urllib.parse.urlsplit(referer)
            headers["Origin"] = f"{parsed.scheme}://{parsed.netloc}"
        return headers

    @classmethod
    async def get_active_domain(cls, impersonate: str = DEFAULT_IMPERSONATE, force_refresh: bool = False) -> str:
        """Dynamically discovers the current working HDHub4u domain."""
        global _cached_active_domain
        if _cached_active_domain and not force_refresh:
            return _cached_active_domain

        headers = cls._get_browser_headers()
        async with AsyncSession(impersonate=impersonate, verify=False) as session:
            for host_url in HOST_ENDPOINTS:
                try:
                    res = await session.get(host_url, headers=headers, timeout=10)
                    if res.status_code == 200:
                        data = _safe_response_json(res, {})
                        if isinstance(data, dict) and "c" in data:
                            raw_target = base64.b64decode(data["c"]).decode("utf-8")
                            parsed = urllib.parse.urlsplit(raw_target)
                            active_domain = f"{parsed.scheme}://{parsed.netloc}"
                            _cached_active_domain = active_domain
                            return active_domain
                except Exception:
                    continue

            try:
                res = await session.get(LANDING_PAGE_URL, headers=headers, timeout=15)
                soup = BeautifulSoup(res.text, "html.parser")
                for a in soup.find_all("a"):
                    href = a.get("href", "")
                    if "hdhub4u" in href and href != LANDING_PAGE_URL:
                        parsed = urllib.parse.urlsplit(href)
                        active_domain = f"{parsed.scheme}://{parsed.netloc}"
                        _cached_active_domain = active_domain
                        return active_domain
            except Exception:
                pass

        _cached_active_domain = DEFAULT_BASE_DOMAIN
        return _cached_active_domain

    @classmethod
    async def get_modlist_mirrors(cls, impersonate: str = DEFAULT_IMPERSONATE, force_refresh: bool = False) -> Dict[str, str]:
        """Discovers active working domains from https://modlist.in."""
        global _cached_modlist_mirrors
        if _cached_modlist_mirrors and not force_refresh:
            return _cached_modlist_mirrors

        defaults = {
            "uhdmovies": "https://uhdmovies.my",
            "moviesmod": "https://moviesmod.ai.in",
            "moviesleech": "https://moviesleech.club",
            "animeflix": "https://animeflix.dad",
        }
        mirrors = dict(defaults)
        headers = cls._get_browser_headers()

        async with AsyncSession(impersonate=impersonate, verify=False) as session:
            for portal_key, portal_type in [
                ("uhdmovies", "uhdmovies"),
                ("moviesmod", "hollywood"),
                ("moviesleech", "bollywood"),
                ("animeflix", "animeflix"),
            ]:
                try:
                    url = f"{MODLIST_PORTAL_URL}/?type={portal_type}"
                    res = await session.get(url, headers=headers, timeout=10)
                    if res.status_code == 200:
                        m_url = re.search(r'url=([^"\'\s>]+)', res.text, re.I)
                        if m_url:
                            target = m_url.group(1).rstrip('/')
                            parsed = urllib.parse.urlsplit(target)
                            mirrors[portal_key] = f"{parsed.scheme}://{parsed.netloc}"
                except Exception:
                    pass

        _cached_modlist_mirrors = mirrors
        return mirrors

    @classmethod
    def replace_domain(cls, url: str, base_domain: str) -> str:
        if not url:
            return ""
        parsed_base = urllib.parse.urlsplit(base_domain)
        parsed_url = urllib.parse.urlsplit(url)
        path = parsed_url.path
        if not path.startswith("/"):
            path = "/" + path
        if parsed_url.query:
            path = f"{path}?{parsed_url.query}"
        return f"{parsed_base.scheme}://{parsed_base.netloc}{path}"

    @classmethod
    def extract_episode_number(cls, text: str) -> Optional[int]:
        if not text:
            return None
        invalid_nums = {480, 720, 1080, 2160}
        m1 = re.search(r"\b[sS]\d{1,2}\s*[ ._-]?\s*[eE]([0-9]{1,3})\b", text)
        if m1:
            val = int(m1.group(1))
            if val not in invalid_nums and 0 < val <= 300:
                return val
        for m in re.finditer(r"\b[eE]([0-9]{1,3})\b", text):
            val = int(m.group(1))
            if val not in invalid_nums and 0 < val <= 300:
                return val
        for m in re.finditer(r"\b(?:episode|ep)\s*[-._]?\s*([0-9]{1,3})\b", text, re.I):
            val = int(m.group(1))
            end_pos = m.end()
            if end_pos < len(text) and text[end_pos:end_pos+1].lower() == 'p':
                continue
            if val not in invalid_nums and 0 < val <= 300:
                return val
        return None

    # ─────────────────────────────────────────────────────────────
    # SOURCE 1: HDHub4u Search & Details
    # ─────────────────────────────────────────────────────────────

    # ─────────────────────────────────────────────────────────────
    # SOURCE 1: HDHub4u Search & Details
    # ─────────────────────────────────────────────────────────────

    @classmethod
    async def search_hdhub4u(
        cls,
        query: str,
        page: int = 1,
        fetch_all: bool = True,
        impersonate: str = DEFAULT_IMPERSONATE
    ) -> List[Dict[str, Any]]:
        clean_q = (query or "").strip()
        if not clean_q:
            return []

        base_domain = await cls.get_active_domain(impersonate=impersonate)
        headers = {
            "Accept": "*/*",
            "Accept-Language": "en-US,en;q=0.9",
            "Origin": base_domain,
            "Referer": f"{base_domain}/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        }

        all_hits = []
        async with AsyncSession(impersonate=impersonate, verify=False) as session:
            # 1. Try active Pingora Typesense cluster
            try:
                pingora_url = (
                    "https://search.pingora.fyi/collections/post/documents/search"
                    f"?q={urllib.parse.quote(clean_q)}"
                    "&query_by=post_title,category,stars,director,imdb_id"
                    "&query_by_weights=4,2,2,2,4&sort_by=sort_by_date:desc&limit=15"
                    f"&highlight_fields=none&use_cache=true&page={page}"
                )
                res = await session.get(pingora_url, headers=headers, timeout=DEFAULT_TIMEOUT)
                if res.status_code == 200:
                    data = _safe_response_json(res, {})
                    if isinstance(data, dict):
                        all_hits.extend(data.get("hits", []))
            except Exception as e:
                print(f"[HDHUB4U PINGORA SEARCH WARNING]: {e}")

            # 2. Fallback to secondary workers cluster if needed
            if not all_hits:
                try:
                    search_url = (
                        f"{SEARCH_BACKEND_URL}?q={urllib.parse.quote(clean_q)}"
                        f"&query_by=post_title,category,director,stars"
                        f"&page={page}&per_page=20&sort_by=post_date:desc"
                    )
                    res = await session.get(search_url, headers=headers, timeout=DEFAULT_TIMEOUT)
                    if res.status_code == 200:
                        fallback_data = _safe_response_json(res, {})
                        if isinstance(fallback_data, dict):
                            all_hits.extend(fallback_data.get("hits", []))
                except Exception as e:
                    print(f"[HDHUB4U WORKERS SEARCH WARNING]: {e}")

        items = []
        seen_urls = set()
        for h in all_hits:
            doc = h.get("document", {})
            title = doc.get("post_title") or doc.get("name") or ""
            raw_url = doc.get("permalink") or doc.get("url") or ""
            if not raw_url and doc.get("post_name"):
                raw_url = f"{base_domain.rstrip('/')}/{doc['post_name']}/"
            url = cls.replace_domain(raw_url, base_domain)

            if not url or url in seen_urls:
                continue
            seen_urls.add(url)

            # Quality tag extraction
            q_tags = []
            for q in ["4K", "2160p", "1080p", "720p", "480p", "HEVC", "Dual Audio", "Hindi", "English"]:
                if re.search(r'\b' + re.escape(q) + r'\b', title, re.I):
                    q_tags.append(q)

            thumb = doc.get("post_thumbnail") or doc.get("thumbnail") or ""

            items.append({
                "title": title,
                "name": title,
                "url": url,
                "permalink": url,
                "thumbnail": thumb,
                "source": "HDHub4u",
                "source_type": "hdhub4u",
                "category": doc.get("category", []),
                "categories": doc.get("category", []),
                "quality_tags": q_tags,
                "post_date": doc.get("post_date", ""),
                "stars": doc.get("stars", []),
            })

        return items

    # ─────────────────────────────────────────────────────────────
    # SOURCE 2: Modlist.in (UHDMovies, MoviesMod, MoviesLeech)
    # ─────────────────────────────────────────────────────────────

    @classmethod
    async def search_modlist(
        cls,
        query: str,
        impersonate: str = DEFAULT_IMPERSONATE
    ) -> List[Dict[str, Any]]:
        clean_q = (query or "").strip()
        if not clean_q:
            return []

        q_words = [w.lower() for w in re.split(r'\s+', clean_q) if len(w) > 2]
        mirrors = await cls.get_modlist_mirrors(impersonate=impersonate)
        headers = cls._get_browser_headers()
        items = []
        seen_urls = set()

        async def search_single_mirror(name: str, domain: str, stype: str):
            res_items = []
            async with AsyncSession(impersonate=impersonate, verify=False) as session:
                try:
                    s_url = f"{domain.rstrip('/')}/?s={urllib.parse.quote(clean_q)}"
                    res = await session.get(s_url, headers=headers, timeout=15)
                    if res.status_code != 200:
                        return []
                    soup = BeautifulSoup(res.text, "html.parser")
                    cards = soup.select("article, .post-item, .latest-post, div.blog-post, .entry-title a")
                    for c in cards:
                        a = c if c.name == "a" else c.find("a")
                        if not a:
                            continue
                        href = a.get("href", "")
                        if not href or any(k in href.lower() for k in ["/category/", "/tag/", "/author/", "/page/", "#", "/genre/", "/how-to", "?type="]):
                            continue
                        if href.startswith("/"):
                            href = f"{domain.rstrip('/')}{href}"
                        title = a.get("title") or a.get_text(strip=True) or (c.get_text(strip=True) if c.name != "a" else "")
                        if len(title) < 5 or any(k in title.lower() for k in ["home", "bollywood", "hollywood", "dual audio", "search", "moviesmod team", "latest released", "imdb top"]):
                            continue

                        # Verify relevant match
                        if q_words and not any(w in title.lower() or w in href.lower() for w in q_words):
                            continue

                        img = c.find("img") if c.name != "a" else None
                        thumb = (img.get("src") or img.get("data-src")) if img else ""

                        q_tags = []
                        for q in ["4K", "2160p", "1080p", "720p", "480p", "HEVC", "Dual Audio", "Hindi", "English"]:
                            if re.search(r'\b' + re.escape(q) + r'\b', title, re.I):
                                q_tags.append(q)

                        if href not in seen_urls:
                            seen_urls.add(href)
                            res_items.append({
                                "title": title,
                                "name": title,
                                "url": href,
                                "permalink": href,
                                "thumbnail": thumb,
                                "source": name,
                                "source_type": stype,
                                "quality_tags": q_tags,
                                "categories": [name],
                            })
                except Exception as e:
                    print(f"[MODLIST {name} ERROR]: {e}")
            return res_items

        tasks = [
            search_single_mirror("UHDMovies", mirrors.get("uhdmovies", "https://uhdmovies.my"), "modlist"),
            search_single_mirror("MoviesMod", mirrors.get("moviesmod", "https://moviesmod.ai.in"), "modlist"),
            search_single_mirror("MoviesLeech", mirrors.get("moviesleech", "https://moviesleech.club"), "modlist"),
        ]
        results_nested = await asyncio.gather(*tasks, return_exceptions=True)
        for r in results_nested:
            if isinstance(r, list):
                items.extend(r)

        return items

    # ─────────────────────────────────────────────────────────────
    # SOURCE 3: Vegamovies Search & Details
    # ─────────────────────────────────────────────────────────────

    @classmethod
    async def search_vegamovies(
        cls,
        query: str,
        domain: str = VEGAMOVIES_BASE_DOMAIN,
        impersonate: str = DEFAULT_IMPERSONATE
    ) -> List[Dict[str, Any]]:
        clean_q = (query or "").strip()
        if not clean_q:
            return []

        q_words = [w.lower() for w in re.split(r'\s+', clean_q) if len(w) > 2]
        headers = cls._get_browser_headers()
        items = []
        seen_urls = set()

        async with AsyncSession(impersonate=impersonate, verify=False) as session:
            try:
                search_url = f"{domain.rstrip('/')}/?s={urllib.parse.quote(clean_q)}"
                res = await session.get(search_url, headers=headers, timeout=15)
                if res.status_code == 200:
                    soup = BeautifulSoup(res.text, "html.parser")
                    for card in soup.select("article, .post-item, .blog-entry"):
                        a = card.find("a")
                        if not a:
                            continue
                        href = a.get("href", "")
                        if not href or not (href.endswith(".html") or "/5" in href or "/4" in href):
                            continue
                        if any(k in href.lower() for k in ["/category/", "/tag/", "/author/", "/page/", "#", "/genre/", "/how-to", "/report"]):
                            continue
                        if href.startswith("/"):
                            href = f"{domain.rstrip('/')}{href}"
                        title = a.get("title") or a.get_text(strip=True) or card.get_text(strip=True)
                        if len(title) < 5 or any(k in title.lower() for k in ["home", "bollywood", "hollywood", "dual audio"]):
                            continue

                        # Verify relevant match
                        if q_words and not any(w in title.lower() or w in href.lower() for w in q_words):
                            continue

                        img = card.find("img")
                        thumb = (img.get("src") or img.get("data-src")) if img else ""

                        q_tags = []
                        for q in ["4K", "2160p", "1080p", "720p", "480p", "HEVC", "Dual Audio", "Hindi", "English"]:
                            if re.search(r'\b' + re.escape(q) + r'\b', title, re.I):
                                q_tags.append(q)

                        if href not in seen_urls:
                            seen_urls.add(href)
                            items.append({
                                "title": title,
                                "name": title,
                                "url": href,
                                "permalink": href,
                                "thumbnail": thumb,
                                "source": "Vegamovies",
                                "source_type": "vegamovies",
                                "quality_tags": q_tags,
                                "categories": ["Vegamovies"],
                            })
            except Exception as e:
                print(f"[VEGAMOVIES SEARCH ERROR]: {e}")

        return items

    # ─────────────────────────────────────────────────────────────
    # UNIFIED MULTI-SOURCE SEARCH ORCHESTRATOR
    # ─────────────────────────────────────────────────────────────

    @classmethod
    async def search_multi_sources(
        cls,
        query: str,
        sources: Optional[List[Dict[str, Any]]] = None,
        impersonate: str = DEFAULT_IMPERSONATE
    ) -> List[Dict[str, Any]]:
        clean_q = (query or "").strip()
        if not clean_q:
            return []

        enabled_types = set()
        vega_domain = VEGAMOVIES_BASE_DOMAIN
        if sources:
            for s in sources:
                if s.get("enabled", True):
                    stype = s.get("type", "").lower()
                    if stype in ["hdhub4u", "modlist", "vegamovies"]:
                        enabled_types.add(stype)
                        if stype == "vegamovies" and (s.get("base_url") or s.get("baseUrl")):
                            vega_domain = str(s.get("base_url") or s.get("baseUrl")).strip().rstrip("/")
        else:
            enabled_types = {"hdhub4u", "modlist", "vegamovies"}

        # Generate query variants (e.g. O'Romeo -> O Romeo, oromeo -> O Romeo)
        variants = [clean_q]
        v1 = re.sub(r"['’`:\-_.]+", " ", clean_q).strip()
        v1 = re.sub(r"\s+", " ", v1)
        if v1 and v1.lower() not in [v.lower() for v in variants]:
            variants.append(v1)

        if re.match(r"^[oO][a-zA-Z]{3,}", clean_q):
            v2 = clean_q[0] + " " + clean_q[1:]
            if v2.lower() not in [v.lower() for v in variants]:
                variants.append(v2)

        v3 = re.sub(r"['’`]+", "", clean_q).strip()
        if v3 and v3.lower() not in [v.lower() for v in variants]:
            variants.append(v3)

        seen_urls = set()
        aggregated = []

        async def run_search_for_query(q_term: str):
            tasks = []
            if "hdhub4u" in enabled_types:
                tasks.append(cls.search_hdhub4u(q_term, impersonate=impersonate))
            if "modlist" in enabled_types:
                tasks.append(cls.search_modlist(q_term, impersonate=impersonate))
            if "vegamovies" in enabled_types:
                async def search_vega_with_fallback(term: str):
                    res = await cls.search_vegamovies(term, domain=vega_domain, impersonate=impersonate)
                    if not res and vega_domain.rstrip("/") != VEGAMOVIES_BASE_DOMAIN.rstrip("/"):
                        res = await cls.search_vegamovies(term, domain=VEGAMOVIES_BASE_DOMAIN, impersonate=impersonate)
                    return res
                tasks.append(search_vega_with_fallback(q_term))

            batch_results = await asyncio.gather(*tasks, return_exceptions=True)
            batch_items = []
            for r in batch_results:
                if isinstance(r, list):
                    batch_items.extend(r)
            return batch_items

        # Execute searches across variants
        for q_variant in variants:
            items = await run_search_for_query(q_variant)
            for item in items:
                u = item.get("url")
                if u and u not in seen_urls:
                    seen_urls.add(u)
                    aggregated.append(item)
            if len(aggregated) >= 3:
                break

        return aggregated

    # ─────────────────────────────────────────────────────────────
    # MULTI-SOURCE MOVIE & SERIES DETAILS EXTRACTOR
    # ─────────────────────────────────────────────────────────────

    GATEWAY_DOMAINS = [
        "hubcloud", "hubdrive", "hblinks", "greenmount", "greenmotors", "mediator", "search-recover",
        "leechpro", "modpro", "links.", "techmny", "fastdl", "fast-dl", "vcloud", "hubcdn", "hdstream4u",
        "nexdrive", "cloud.unblockedgames", "unblockedgames", "gdirect", "gdflix", "filepress", "pixeldrain", "drive",
        "multicloudlinks", "multidownload", "dr1.", "gamerxyt", "hubstream", "linkrit", "buzzheavier", "gofile"
    ]

    @classmethod
    def _is_homepage_or_nav_url(cls, href: str) -> bool:
        return _is_homepage_url(href)

    @classmethod
    def is_intermediate_url(cls, url: str) -> bool:
        if not url or cls._is_homepage_or_nav_url(url):
            return False
        parsed = urllib.parse.urlparse(url.strip())
        host_path = f"{parsed.netloc}{parsed.path}".lower()
        if "dl.php" in host_path:
            return True
        if (parsed.netloc.lower().startswith("gpdl.") or ".workers.dev" in parsed.netloc.lower()) and "id=" in (parsed.query or "").lower():
            return True
        if any(cdn in host_path for cdn in ["video-downloads.googleusercontent.com", "pixeldrain.com/api/file", "workers.dev", "r2.dev", "r2.cloudflarestorage.com", "storage.googleapis.com"]):
            return False
        return any(gw in host_path for gw in cls.GATEWAY_DOMAINS)

    @classmethod
    def _is_valid_download_gateway_url(cls, href: str) -> bool:
        if not href or cls._is_homepage_or_nav_url(href):
            return False
        h = href.lower()
        if any(bad in h for bad in [
            "/how-to-", "telegram", "t.me", "#", "report", "/category/", "/tag/", "/author/",
            "/page/", "/genre/", "google.com", "whatsapp", "extraimage.", "imgbb.", "postimg.", "pixhost.", "imagebam.",
            "tinyurl.com", "one.one.one.one", "/admin", "/login"
        ]):
            return False
        return any(gw in h for gw in cls.GATEWAY_DOMAINS)

    @classmethod
    def _find_nearest_heading_context(cls, element) -> str:
        parent = element.parent
        if parent:
            prev_sib = parent.find_previous_sibling(["p", "h1", "h2", "h3", "h4", "h5", "h6", "div"])
            if prev_sib:
                t = prev_sib.get_text(" ", strip=True)
                if any(q in t.lower() for q in ["480p", "720p", "1080p", "4k", "2160p", "episode", "pack", "batch", "zip", "download "]):
                    return t

        parent_text = parent.get_text(" ", strip=True) if parent else ""
        if any(q in parent_text.lower() for q in ["480p", "720p", "1080p", "4k", "2160p", "episode", "pack", "batch", "zip", "season"]):
            return parent_text

        for prev in element.find_all_previous(["h1", "h2", "h3", "h4", "h5", "h6", "p", "strong"]):
            t = prev.get_text(" ", strip=True)
            if len(t) < 120 and any(q in t.lower() for q in ["480p", "720p", "1080p", "4k", "2160p", "episode", "pack", "batch", "zip", "download "]):
                return t

        return parent_text

    @classmethod
    def _find_nearest_episode_num(cls, element) -> Optional[int]:
        invalid = {480, 720, 1080, 2160}
        direct_text = element.get_text(" ", strip=True) + " " + (element.parent.get_text(" ", strip=True) if element.parent else "")
        m = re.search(r'\b(?:episode|ep)\s*[-._]?\s*([0-9]{1,3})\b', direct_text, re.I)
        if m and int(m.group(1)) not in invalid:
            return int(m.group(1))

        # Check previous siblings or headings, stopping at batch boundaries (NEVER check ancestor 'div' tags)
        for prev in element.find_all_previous(["h1", "h2", "h3", "h4", "h5", "h6", "p", "strong", "b"]):
            t = prev.get_text(" ", strip=True)
            if any(k in t.lower() for k in ["zip", "batch", "pack", "full season", "download links", "sdr web-dl", "complete series", "complete season"]):
                return None
            m = re.search(r'\b(?:episode|ep)\s*[-._]?\s*([0-9]{1,3})\b', t, re.I)
            if m and int(m.group(1)) not in invalid:
                return int(m.group(1))
        return None

    @classmethod
    def _extract_clean_size(cls, text: str) -> str:
        m = re.search(r'\[([0-9.]+\s*(?:MB|GB|mb|gb|GD|gd)(?:/[a-zA-Z]+)?)\]|\b([0-9.]+\s*(?:MB|GB|mb|gb))\b', text or '', re.I)
        if m:
            val = (m.group(1) or m.group(2)).strip()
            return val.replace('GD', 'GB').replace('gd', 'GB')
        return ''

    @classmethod
    def _extract_clean_res(cls, text: str, fallback: str = "720p") -> str:
        t = (text or '').lower()
        if '4k' in t or '2160p' in t or 'uhd' in t:
            return '4K'
        if '1080p' in t or 'fhd' in t:
            return '1080p'
        if '720p' in t or 'hd' in t:
            return '720p'
        if '480p' in t or 'sd' in t:
            return '480p'
        return fallback

    @classmethod
    async def _parse_page_download_options(
        cls, 
        html: str, 
        url: str, 
        source_name: str,
        session: Optional[AsyncSession] = None,
        impersonate: str = DEFAULT_IMPERSONATE
    ) -> Dict[str, Any]:
        soup = BeautifulSoup(html, "html.parser")
        raw_title = soup.title.string.strip() if soup.title else ""
        for prefix in ["HDHub4u", "Vegamovies", "MoviesMod", "UHDMovies", "MoviesLeech", "– Official", "- Vegamovies", "| MoviesMod", "– HDHub4u Official", "Download"]:
            raw_title = raw_title.replace(prefix, "").strip()

        is_series = bool(re.search(r'season|\bS\d+\b|all episode|episodes', raw_title, re.I))

        options = []
        seen_hrefs = set()
        archive_tasks = []

        headers = cls._get_browser_headers(referer=url)

        for a in soup.find_all("a"):
            href = a.get("href", "").strip()
            if not cls._is_valid_download_gateway_url(href) or href in seen_hrefs:
                continue

            a_text = a.get_text(" ", strip=True)
            parent = a.parent
            parent_text = parent.get_text(" ", strip=True) if parent else ""
            has_img = bool(a.find("img"))

            # Skip screenshot images / image gallery links wrapped in anchor tags
            if has_img and not a_text:
                img_tag = a.find("img")
                img_alt = (img_tag.get("alt") or "").lower() if img_tag else ""
                if not any(k in img_alt for k in ["download", "torrent", "gdrive", "direct"]):
                    continue

            # If anchor text is empty or purely navigational / brand / category words
            nav_words = [
                "movie", "movies", "hollywood", "bollywood", "how to download", "how to download ?",
                "telegram", "watch online", "click here", "join our telegram", "hdhub4u", "hdhub4u.tv",
                "hdhub4u.hot", "hdhub4u.ms", "hdhub4u.gratis", "vegamovies", "moviesmod", "uhdmovies",
                "moviesleech", "4khdhub", "official", "home", "home🏠"
            ]
            a_norm = a_text.strip().lower()
            has_dl_in_a = bool(re.search(
                r'\b(?:480p|720p|1080p|2160p|4k|download|episode|ep|batch|pack|zip|links?|g-?drive|hubcloud|hubdrive|hubcdn|direct|server|\d+(?:\.\d+)?\s*(?:gb|mb))\b',
                a_text,
                re.I
            ))
            if not a_text or any(a_norm == nw for nw in nav_words) or (
                re.search(r'(?:hdhub4u|vegamovies|moviesmod|uhdmovies|moviesleech|4khdhub|avoid\s+fake|official\s+domain)', a_text, re.I)
                and not has_dl_in_a
            ):
                if not has_dl_in_a:
                    continue

            # Reject inline brand/nav links embedded inside a long post synopsis paragraph (>220 chars)
            if len(parent_text) > 220 and not has_dl_in_a:
                continue

            # Must have either explicit resolution, size, or download keywords in link or immediate context
            if not re.search(r'\b(?:480p|720p|1080p|2160p|4k|batch|pack|zip|episode|ep|download|g-drive|drive|links)\b', a_text + " " + parent_text, re.I):
                continue

            seen_hrefs.add(href)
            heading_context = cls._find_nearest_heading_context(a)

            full_context = f"{heading_context} | {parent_text} | {a_text}".strip()

            res = cls._extract_clean_res(a_text, "") or cls._extract_clean_res(parent_text, "") or cls._extract_clean_res(heading_context, "720p")
            size = cls._extract_clean_size(a_text) or cls._extract_clean_size(parent_text) or cls._extract_clean_size(heading_context)

            # Check if this link in a series post is positioned before the single episode section
            prev_headings = [h.get_text(" ", strip=True).lower() for h in a.find_all_previous(["h1", "h2", "h3", "h4"])]
            is_before_single_eps = False
            for h in prev_headings:
                if any(k in h for k in ["single episode", "episode links", "episodes links"]):
                    break
                if any(k in h for k in ["download links", "zip", "batch", "pack", "full season", "full series", "complete", "season 1", "season 2", "season 3", "season 4", "season 5"]):
                    is_before_single_eps = True
                    break

            has_ep_in_link = bool(re.search(r'\b(?:episode|ep)\s*[-._]?\s*([0-9]{1,3})\b', a_text + " " + parent_text, re.I))
            is_gdrive_hub = bool("g-drive" in a_text.lower() or "drive" in a_text.lower() or "episode" in a_text.lower())
            is_batch_btn = bool("batch" in a_text.lower() or "zip" in a_text.lower() or "pack" in a_text.lower() or "complete" in a_text.lower() or "full season" in a_text.lower())
            
            if is_series and is_before_single_eps and not has_ep_in_link:
                is_batch = True
            elif is_batch_btn:
                is_batch = True
            elif is_gdrive_hub:
                is_batch = False
            else:
                is_batch = bool(
                    any(k in parent_text.lower() for k in ["pack", "complete", "full season", "sdr web-dl"]) or
                    any(k in heading_context.lower() for k in ["pack", "complete", "full season", "sdr web-dl"]) or
                    ("hevc [" in parent_text.lower() and not re.search(r'\bepisode\b', parent_text, re.I))
                )

            # Deep Sub-Archive Page Expansion (LeechPro / ModPro / Archive Hubs)
            if ("leechpro.blog/archives/" in href or "links.modpro.in/archives/" in href) and is_series and not is_batch:
                archive_tasks.append((href, res, size, full_context))
                continue

            ep_num = None if is_batch else cls._find_nearest_episode_num(a)

            if is_series and ep_num:
                opt_label = f"Episode {ep_num:02d} [{res}]" + (f" [{size}]" if size else "")
                cat_type = "episode"
                ep_val = ep_num
                is_batch_val = False
            elif is_series and (is_batch or not ep_num):
                codec = "[HEVC]" if "hevc" in full_context.lower() or "x265" in full_context.lower() else "[x264]"
                opt_label = f"Full Season Batch {res} {codec}" + (f" [{size}]" if size else "")
                cat_type = "batch_pack"
                ep_val = None
                is_batch_val = True
            else:
                codec = "[HEVC]" if "hevc" in full_context.lower() or "x265" in full_context.lower() else ""
                opt_label = f"{res} {codec}" + (f" [{size}]" if size else "").strip()
                cat_type = "movie"
                ep_val = None
                is_batch_val = False

            opt_idx = len(options)
            opt_obj = {
                "label": opt_label,
                "quality": res,
                "size": size,
                "is_batch": is_batch_val,
                "episode_num": ep_val,
                "category_type": cat_type,
                "link_url": href,
                "server_name": "Direct Fast CDN",
                "server_type": "💾 Fast Server"
            }
            options.append(opt_obj)

            # Expand HubDrive /packs/ pages so batch points directly to its .zip file AND individual episodes are also surfaced
            if "hubdrive." in href.lower() and "/packs/" in href.lower():
                archive_tasks.append(("hubdrive_pack", opt_idx, href, res, size, full_context))

        # Process any sub-archive & HubDrive /packs/ tasks concurrently
        if archive_tasks and session:
            async def fetch_archive(task):
                if isinstance(task, tuple) and len(task) == 6 and task[0] == "hubdrive_pack":
                    _, opt_idx, pack_url, arch_res, arch_sz, arch_ctx = task
                    try:
                        pack_res_obj = await session.get(pack_url, headers=headers, timeout=DEFAULT_TIMEOUT)
                        pack_soup = BeautifulSoup(pack_res_obj.text, "html.parser")
                        base_pack_url = str(pack_res_obj.url or pack_url)
                        zip_links: List[Tuple[str, str]] = []
                        eps: List[Dict[str, Any]] = []
                        seen_pack_urls: Set[str] = set()
                        for pack_a in pack_soup.find_all("a"):
                            raw_h = (pack_a.get("href") or "").strip()
                            if not raw_h or raw_h.startswith("#"):
                                continue
                            h = urllib.parse.urljoin(base_pack_url, raw_h)
                            if h in seen_pack_urls or cls._is_homepage_or_nav_url(h):
                                continue
                            if "/file/" not in h.lower() and not cls._is_valid_download_gateway_url(h):
                                continue
                            seen_pack_urls.add(h)
                            row = pack_a.find_parent(["div", "li", "tr"])
                            row_text = row.get_text(" ", strip=True) if row else pack_a.get_text(" ", strip=True)
                            ep_n = cls.extract_episode_number(row_text)
                            ep_sz = cls._extract_clean_size(row_text)
                            is_zip = bool(re.search(r'\.(?:zip|rar|7z|tar)(?:\s|$)', row_text, re.I)) or (
                                not ep_n and bool(re.search(r'\b(?:batch|pack|complete|full\s*season)\b', row_text, re.I))
                            )
                            if is_zip:
                                zip_links.append((h, ep_sz))
                            elif ep_n:
                                eps.append({
                                    "label": f"Episode {ep_n:02d} [{arch_res}]" + (f" [{ep_sz}]" if ep_sz else ""),
                                    "quality": arch_res,
                                    "size": ep_sz or "",
                                    "is_batch": False,
                                    "episode_num": ep_n,
                                    "category_type": "episode",
                                    "link_url": h,
                                    "server_name": "Direct Fast CDN",
                                    "server_type": "💾 Fast Server"
                                })
                        return ("hubdrive_pack", opt_idx, pack_url, zip_links, eps)
                    except Exception as e:
                        print(f"[HUBDRIVE PACK FETCH ERROR] {pack_url}: {e}")
                        return ("hubdrive_pack", opt_idx, pack_url, [], [])

                arch_url, arch_res, arch_sz, arch_ctx = task
                try:
                    arch_res_obj = await session.get(arch_url, headers=headers, timeout=DEFAULT_TIMEOUT)
                    arch_soup = BeautifulSoup(arch_res_obj.text, "html.parser")
                    base_arch_url = str(arch_res_obj.url or arch_url)
                    eps = []
                    for arch_a in arch_soup.find_all("a"):
                        raw_h = (arch_a.get("href") or "").strip()
                        h = urllib.parse.urljoin(base_arch_url, raw_h) if raw_h else ""
                        t = arch_a.get_text(" ", strip=True)
                        ep_n = cls.extract_episode_number(t)
                        if ep_n and cls._is_valid_download_gateway_url(h):
                            ep_sz = cls._extract_clean_size(t) or arch_sz
                            eps.append({
                                "label": f"Episode {ep_n:02d} [{arch_res}]" + (f" [{ep_sz}]" if ep_sz else ""),
                                "quality": arch_res,
                                "size": ep_sz,
                                "is_batch": False,
                                "episode_num": ep_n,
                                "category_type": "episode",
                                "link_url": h,
                                "server_name": "Direct Fast CDN",
                                "server_type": "💾 Fast Server"
                            })
                    return ("archive", eps)
                except Exception as e:
                    print(f"[ARCHIVE FETCH ERROR] {arch_url}: {e}")
                    return ("archive", [])

            results = await asyncio.gather(*[fetch_archive(t) for t in archive_tasks])
            remove_indices: Set[int] = set()
            for res_item in results:
                if res_item[0] == "hubdrive_pack":
                    _, opt_idx, pack_url, zip_links, eps = res_item
                    if zip_links:
                        primary_zip, zip_sz = zip_links[0]
                        options[opt_idx]["link_url"] = primary_zip
                        if zip_sz and not options[opt_idx].get("size"):
                            options[opt_idx]["size"] = zip_sz
                        options[opt_idx]["mirror_urls"] = [z[0] for z in zip_links] + [pack_url]
                    elif eps:
                        # Pack page contained only individual episodes and no batch archive
                        remove_indices.add(opt_idx)
                    options.extend(eps)
                else:
                    options.extend(res_item[1])
            if remove_indices:
                options = [opt for idx, opt in enumerate(options) if idx not in remove_indices]

        # Backward compatible downloads dictionary with standardized batch_ and episode_ keys
        downloads_map = {}
        for opt in options:
            if opt.get("category_type") == "batch_pack" or opt.get("is_batch"):
                base_k = re.sub(r'[^a-zA-Z0-9_]+', '_', opt['label'].lower()).strip('_')
                k = f"batch_{base_k}" if not base_k.startswith("batch_") else base_k
            elif opt.get("episode_num"):
                ep_n = opt["episode_num"]
                q = (opt.get("quality") or "720p").lower()
                sz = re.sub(r'[^a-zA-Z0-9]+', '_', opt.get("size") or "").strip('_').lower()
                k = f"episode_{ep_n:02d}_{q}" + (f"_{sz}" if sz else "")
            else:
                k = re.sub(r'[^a-zA-Z0-9_]+', '_', opt['label'].lower()).strip('_')

            urls_to_add = [opt["link_url"]] + [u for u in (opt.get("mirror_urls") or []) if u and u != opt["link_url"]]
            existing_bucket = downloads_map.setdefault(k, [])
            for dl_u in urls_to_add:
                if not any(item.get("download_url") == dl_u for item in existing_bucket):
                    existing_bucket.append({
                        "server_name": opt["server_name"],
                        "server_type": opt["server_type"],
                        "download_url": dl_u,
                        "file_size": opt["size"]
                    })

        poster = ""
        img = soup.find("img", class_=lambda c: c and any(k in c for k in ["attachment", "post", "thumb", "entry"]))
        if img:
            poster = img.get("src") or img.get("data-src") or ""

        return {
            "title": raw_title,
            "name": raw_title,
            "url": url,
            "poster": poster,
            "thumbnail": poster,
            "is_tv_series": is_series,
            "download_options": options,
            "downloads": downloads_map,
            "source": source_name
        }

    @classmethod
    async def get_movie_details(
        cls,
        movie_url: str,
        impersonate: str = DEFAULT_IMPERSONATE
    ) -> Dict[str, Any]:
        """Scrapes movie/show detail page and returns all structured download options."""
        url_lower = movie_url.lower()

        if "vegamovies" in url_lower:
            return await cls._get_vegamovies_details(movie_url, impersonate=impersonate)
        if any(k in url_lower for k in ["moviesmod", "uhdmovies", "moviesleech", "animeflix"]):
            return await cls._get_modlist_details(movie_url, impersonate=impersonate)

        return await cls._get_hdhub4u_details(movie_url, impersonate=impersonate)

    @classmethod
    async def _get_vegamovies_details(cls, movie_url: str, impersonate: str = DEFAULT_IMPERSONATE) -> Dict[str, Any]:
        headers = cls._get_browser_headers()
        async with AsyncSession(impersonate=impersonate, verify=False) as session:
            try:
                res = await session.get(movie_url, headers=headers, timeout=DEFAULT_TIMEOUT)
                return await cls._parse_page_download_options(res.text, movie_url, "Vegamovies", session=session, impersonate=impersonate)
            except Exception as e:
                print(f"[VEGAMOVIES DETAILS ERROR]: {e}")
                return {"name": "", "title": "", "url": movie_url, "downloads": {}, "download_options": []}

    @classmethod
    async def _get_modlist_details(cls, movie_url: str, impersonate: str = DEFAULT_IMPERSONATE) -> Dict[str, Any]:
        headers = cls._get_browser_headers()
        async with AsyncSession(impersonate=impersonate, verify=False) as session:
            try:
                res = await session.get(movie_url, headers=headers, timeout=DEFAULT_TIMEOUT)
                return await cls._parse_page_download_options(res.text, movie_url, "Modlist", session=session, impersonate=impersonate)
            except Exception as e:
                print(f"[MODLIST DETAILS ERROR]: {e}")
                return {"name": "", "title": "", "url": movie_url, "downloads": {}, "download_options": []}

    @classmethod
    async def _get_hdhub4u_details(cls, movie_url: str, impersonate: str = DEFAULT_IMPERSONATE) -> Dict[str, Any]:
        headers = cls._get_browser_headers()
        async with AsyncSession(impersonate=impersonate, verify=False) as session:
            try:
                res = await session.get(movie_url, headers=headers, timeout=DEFAULT_TIMEOUT)
                return await cls._parse_page_download_options(res.text, movie_url, "HDHub4u", session=session, impersonate=impersonate)
            except Exception as e:
                print(f"[HDHUB4U DETAILS ERROR]: {e}")
                return {"name": "", "title": "", "url": movie_url, "downloads": {}, "download_options": []}

    # ─────────────────────────────────────────────────────────────
    # 0s INTERMEDIATE REDIRECT BYPASSER & DIRECT LINK RESOLVER
    # ─────────────────────────────────────────────────────────────

    @classmethod
    async def bypass_intermediate_link(cls, link_url: str, referer: Optional[str] = None, impersonate: str = DEFAULT_IMPERSONATE) -> str:
        """Instant 0-second bypass of mediator redirect sites (greenmotors, unblockedgames, modpro, etc.)."""
        ref = referer or _cached_active_domain or "https://new6.hdhub4u.cl/"
        headers = cls._get_browser_headers(referer=ref)
        cur_url = link_url
        visited: Set[str] = set()

        async with AsyncSession(impersonate=impersonate, verify=False) as session:
            for _hop in range(3):
                if not cur_url or cur_url in visited:
                    break
                visited.add(cur_url)
                next_url: Optional[str] = None
                hop_headers = {**headers, "Referer": ref if _hop == 0 else cur_url}

                try:
                    # ModPro / UnblockedGames auto-bypass
                    if "unblockedgames" in cur_url.lower() or "links.modpro" in cur_url.lower() or "leechpro" in cur_url.lower():
                        res1 = await session.get(cur_url, headers=hop_headers, timeout=15)
                        soup1 = BeautifulSoup(res1.text, "html.parser")
                        form1 = soup1.find("form", id="landing")
                        if form1:
                            data1 = {inp.get("name"): inp.get("value") for inp in form1.find_all("input")}
                            res2 = await session.post("https://cloud.unblockedgames.world/", data=data1, headers={**hop_headers, "Referer": cur_url}, timeout=15)
                            soup2 = BeautifulSoup(res2.text, "html.parser")
                            form2 = soup2.find("form", id="landing")
                            if form2:
                                act2 = form2.get("action") or "https://cloud.unblockedgames.world/"
                                act2_url = act2 if act2.startswith("http") else urllib.parse.urljoin("https://cloud.unblockedgames.world/", act2)
                                data2 = {inp.get("name"): inp.get("value") for inp in form2.find_all("input")}
                                res3 = await session.post(act2_url, data=data2, headers={**hop_headers, "Referer": "https://cloud.unblockedgames.world/"}, timeout=15)

                                m_cookie = re.search(r"s_343\s*\(\s*['\"]([^'\"]+)['\"]\s*,\s*['\"]([^'\"]+)['\"]", res3.text)
                                m_go = re.search(r"c\.setAttribute\s*\(\s*['\"]href['\"]\s*,\s*['\"]([^'\"]+)['\"]", res3.text)
                                if m_cookie and m_go:
                                    c_name, c_val = m_cookie.group(1), m_cookie.group(2)
                                    res4 = await session.get(m_go.group(1), cookies={c_name: c_val}, headers={**hop_headers, "Referer": act2_url}, timeout=15)
                                    m_ref = re.search(r'url=([^"\'\s>]+)', res4.text, re.I)
                                    if m_ref and not cls._is_homepage_or_nav_url(m_ref.group(1)):
                                        next_url = m_ref.group(1)

                    if not next_url:
                        # Greenmotors / Greenmount / Homelander mediator bypass (requires valid Referer)
                        res = await session.get(cur_url, headers=hop_headers, timeout=DEFAULT_TIMEOUT)

                        def _accept_candidate(cand: Optional[str]) -> Optional[str]:
                            if not cand or not cand.startswith("http"):
                                return None
                            if cls._is_homepage_or_nav_url(cand):
                                return None
                            low = cand.lower()
                            if any(bad in low for bad in ["extraimage.", "imgbb.", "postimg.", "pixhost.", "imagebam.", "telegram", "t.me", "facebook", "twitter"]):
                                return None
                            if cand in visited:
                                return None
                            return cand

                        # 1. Check all s('o', '...') encoded payloads
                        for m_s in re.finditer(r"s\s*\(\s*['\"]o['\"]\s*,\s*['\"]([A-Za-z0-9+/=_-]{30,})['\"]", res.text):
                            cand = _accept_candidate(_decode_greenmotors_payload(m_s.group(1)))
                            if cand:
                                next_url = cand
                                break

                        # 2. Check all large base64 strings in scripts
                        if not next_url:
                            for m_str in re.finditer(r"['\"]([A-Za-z0-9+/=_-]{60,})['\"]", res.text):
                                cand = _accept_candidate(_decode_greenmotors_payload(m_str.group(1), quiet=True))
                                if cand:
                                    next_url = cand
                                    break

                        # 3. Check TARGET_URL / JS location redirects / meta refresh
                        if not next_url:
                            for pat in [
                                r'const\s+TARGET_URL\s*=\s*["\']([^"\']+)["\']',
                                r'(?:window\.)?location(?:\.href)?\s*=\s*["\']([^"\']+)["\']',
                                r'location\.replace\s*\(\s*["\']([^"\']+)["\']\s*\)',
                                r'<meta[^>]+http-equiv=["\']refresh["\'][^>]+content=["\'][^"\']*url=([^"\'\s>]+)',
                            ]:
                                for m_pat in re.finditer(pat, res.text, re.I):
                                    cand = _accept_candidate(m_pat.group(1))
                                    if cand:
                                        next_url = cand
                                        break
                                if next_url:
                                    break

                        # 4. Check all direct gateway anchors in body
                        if not next_url:
                            for m_href in re.finditer(r'href=["\']([^"\']*(?:hubcloud|hubdrive|hblinks|hubcdn|hdstream4u|multicloudlinks|nexdrive|pixeldrain)[^"\']*)["\']', res.text, re.I):
                                cand = _accept_candidate(m_href.group(1))
                                if cand:
                                    next_url = cand
                                    break

                    if not next_url:
                        break
                    cur_url = next_url
                    low_next = cur_url.lower()
                    # Continue bypassing only if next_url is still a mediator redirector
                    if not any(m in low_next for m in ["greenmount", "greenmotors", "unblockedgames", "links.modpro"]):
                        return cur_url
                except Exception as e:
                    print(f"[BYPASS ERROR] {cur_url}: {e}")
                    break

        return cur_url if cur_url != link_url else link_url

    @staticmethod
    def _unwrap_dl_wrapper_url(url: str) -> str:
        cur = (url or "").strip()
        for _ in range(2):
            if not cur:
                break
            try:
                parsed = urllib.parse.urlparse(cur)
                if "dl.php" in parsed.path.lower() or "cryptonewz." in parsed.netloc.lower():
                    qs = urllib.parse.parse_qs(parsed.query)
                    inner = (qs.get("link") or [None])[0]
                    if inner and inner.startswith("http"):
                        cur = urllib.parse.unquote(inner).strip()
                        continue
            except Exception:
                pass
            break
        return cur

    @staticmethod
    def _is_direct_cdn_url(url: str) -> bool:
        raw = (url or "").strip()
        if not raw:
            return False
        parsed = urllib.parse.urlparse(raw)
        host = parsed.netloc.lower()
        path = parsed.path.lower()
        host_path = f"{host}{path}"
        query = (parsed.query or "").lower()
        # Never treat dl.php HTML generator wrappers or gpdl/workers ?id= redirectors as direct binary CDNs
        if "dl.php" in path or "cryptonewz." in host:
            return False
        if ("gpdl." in host or "workers.dev" in host) and "id=" in query:
            return False
        return any(k in host_path for k in [
            "video-downloads.googleusercontent.com", "pixeldrain.com/api/file", "workers.dev",
            "r2.dev", "pub-", "r2.cloudflarestorage.com", "storage.googleapis.com",
            "fsl-", "fsl.", "s3.amazonaws.com"
        ]) or bool(re.search(r'\.(?:mkv|mp4|zip|rar|7z)$', path) or "response-content-disposition=" in query)

    @classmethod
    def _merge_resolved_results(
        cls,
        results: List[Dict[str, Any]],
        fallback_source_url: str,
        fallback_filename: str = ""
    ) -> Dict[str, Any]:
        merged: List[Dict[str, Any]] = []
        seen_urls: Set[str] = set()
        chosen_source = fallback_source_url
        chosen_name = ""
        placeholder_names = {"", "Movie Download File", "Direct Download File", "redirecting ...", "HubCloud - File Search"}

        for r in results:
            if not isinstance(r, dict):
                continue
            r_name = (r.get("filename") or "").strip()
            if r_name and r_name not in placeholder_names and not chosen_name:
                chosen_name = r_name
            r_dls = r.get("final_downloads") or []
            if r_dls and chosen_source == fallback_source_url and r.get("source_url"):
                chosen_source = r["source_url"]
            for dl in r_dls:
                dl_url = (dl.get("download_url") or "").strip()
                if not dl_url or dl_url in seen_urls or cls._is_homepage_or_nav_url(dl_url):
                    continue
                seen_urls.add(dl_url)
                merged.append(dl)

        if not chosen_name:
            chosen_name = fallback_filename if fallback_filename and fallback_filename not in placeholder_names else "Movie Download File"

        return {
            "source_url": chosen_source,
            "filename": chosen_name,
            "final_downloads": merged,
            "total_servers": len(merged),
            "is_streamable": bool(merged)
        }

    @classmethod
    async def _resolve_candidate_urls(
        cls,
        candidate_urls: List[str],
        impersonate: str,
        visited: Set[str],
        depth: int,
        max_candidates: int = 10
    ) -> List[Dict[str, Any]]:
        clean_urls: List[str] = []
        seen_local: Set[str] = set()
        for u in candidate_urls:
            cu = (u or "").strip()
            if not cu or cu in seen_local or cu in visited or cls._is_homepage_or_nav_url(cu):
                continue
            seen_local.add(cu)
            clean_urls.append(cu)
            if len(clean_urls) >= max_candidates:
                break

        if not clean_urls:
            return []

        raw_results = await asyncio.gather(
            *[cls.extract_final_download_links(cu, impersonate=impersonate, _visited=set(visited), _depth=depth + 1) for cu in clean_urls],
            return_exceptions=True
        )
        return [r for r in raw_results if isinstance(r, dict) and r.get("total_servers", 0) > 0]

    @classmethod
    async def _safe_fetch_page_or_file(
        cls,
        session: AsyncSession,
        url: str,
        headers: Dict[str, str],
        timeout: int = DEFAULT_TIMEOUT,
        max_bytes: int = 1024 * 1024,
    ) -> Dict[str, Any]:
        """Follows redirects hop-by-hop without downloading large files; stops immediately on binary streams/CDNs."""
        cur_url = cls._unwrap_dl_wrapper_url(url)
        if cls._is_direct_cdn_url(cur_url):
            return {"status": 200, "url": cur_url, "direct_file_url": cur_url, "text": "", "headers": {}}
        req_headers = {**headers, "Range": f"bytes=0-{max_bytes - 1}"}

        for _ in range(6):
            r = await session.get(cur_url, headers=req_headers, allow_redirects=False, timeout=timeout)
            status = r.status_code
            hdrs = {str(k).lower(): str(v) for k, v in (r.headers or {}).items()}
            location = hdrs.get("location")
            if status in (301, 302, 303, 307, 308) and location:
                nxt = cls._unwrap_dl_wrapper_url(urllib.parse.urljoin(cur_url, location))
                if cls._is_homepage_or_nav_url(nxt):
                    return {"status": status, "url": nxt, "direct_file_url": None, "text": "", "headers": hdrs}
                if cls._is_direct_cdn_url(nxt):
                    return {"status": status, "url": nxt, "direct_file_url": nxt, "text": "", "headers": hdrs}
                cur_url = nxt
                continue

            ctype = (hdrs.get("content-type") or "").lower()
            cdisp = (hdrs.get("content-disposition") or "").lower()
            crange = hdrs.get("content-range") or ""
            total_size = 0
            if "/" in crange:
                try:
                    total_size = int(crange.rsplit("/", 1)[1].strip())
                except (ValueError, TypeError):
                    total_size = 0
            if total_size == 0:
                try:
                    total_size = int(hdrs.get("content-length") or 0)
                except (ValueError, TypeError):
                    total_size = 0

            is_html_resp = ("html" in ctype or "xhtml" in ctype) and "attachment" not in cdisp
            is_binary_stream = (not is_html_resp) and (
                "attachment" in cdisp
                or total_size > 2 * max_bytes
                or (ctype and not any(t in ctype for t in ["html", "json", "text/plain", "javascript", "xml", "xhtml"]))
                or cls._is_direct_cdn_url(cur_url)
            )
            if status < 400 and is_binary_stream and not cls._is_homepage_or_nav_url(cur_url):
                return {
                    "status": status,
                    "url": cur_url,
                    "direct_file_url": cur_url,
                    "text": "",
                    "headers": hdrs,
                }

            return {
                "status": status,
                "url": cur_url,
                "direct_file_url": None,
                "text": r.text,
                "headers": hdrs,
            }

        return {"status": 0, "url": cur_url, "direct_file_url": None, "text": "", "headers": {}}

    @classmethod
    async def extract_final_download_links(
        cls,
        link_url: str,
        impersonate: str = DEFAULT_IMPERSONATE,
        _visited: Optional[Set[str]] = None,
        _depth: int = 0
    ) -> Dict[str, Any]:
        """Resolves intermediate URLs (HubCloud, HubDrive, HBLinks, NexDrive, FastDL, UnblockedGames) into direct streaming CDN URLs, trying all available mirrors."""
        empty_result = {
            "source_url": link_url,
            "filename": "",
            "final_downloads": [],
            "total_servers": 0
        }
        if not link_url or _depth > 4:
            return empty_result

        visited = set(_visited) if _visited is not None else set()
        norm_in = link_url.strip()
        if norm_in in visited or cls._is_homepage_or_nav_url(norm_in):
            return empty_result
        visited.add(norm_in)

        ref = _cached_active_domain or "https://new6.hdhub4u.cl/"
        headers = cls._get_browser_headers(referer=ref)
        target_url = norm_in

        in_low = norm_in.lower()
        is_mediator = any(k in in_low for k in ["greenmount", "greenmotors", "unblockedgames", "modpro", "leechpro"]) or (
            "id=" in in_low and not any(h in in_low for h in ["hubcloud", "gamerxyt", "hubdrive", "hubcdn", "pixeldrain", "hblinks", "r2.", "workers.dev"])
        )
        if is_mediator:
            target_url = (await cls.bypass_intermediate_link(norm_in, referer=ref, impersonate=impersonate)).strip()
            visited.add(target_url)

        url_lower = target_url.lower()

        # Reject bare site homepages or unbypassed mediator redirects immediately
        if cls._is_homepage_or_nav_url(target_url) or any(m in url_lower for m in ["greenmotors.", "greenmount.", "cloud.unblockedgames"]):
            return empty_result

        # Direct CDN fast-path (unwrap dl.php / gpdl / workers ?id= redirectors cleanly first)
        target_url = cls._unwrap_dl_wrapper_url(target_url)
        url_lower = target_url.lower()
        if cls._is_direct_cdn_url(url_lower):
            return {
                "source_url": target_url,
                "filename": "Direct Download File",
                "final_downloads": [{
                    "server_name": "Download [Server : 10Gbps]",
                    "server_type": "⚡ Server : 10Gbps High Speed (Google CDN)",
                    "download_url": target_url,
                    "file_size": ""
                }],
                "total_servers": 1,
                "is_streamable": True
            }

        if ("gpdl." in url_lower or ".workers.dev" in url_lower) and "id=" in url_lower:
            try:
                async with AsyncSession(impersonate=impersonate, verify=False) as session:
                    res_gpdl = await cls._safe_fetch_page_or_file(session, target_url, headers, timeout=12)
                    resolved_cdn = res_gpdl.get("direct_file_url") or cls._unwrap_dl_wrapper_url(res_gpdl.get("url", ""))
                    if resolved_cdn and resolved_cdn != target_url and cls._is_direct_cdn_url(resolved_cdn):
                        return {
                            "source_url": target_url,
                            "filename": "Direct Download File",
                            "final_downloads": [{
                                "server_name": "Download [Server : 10Gbps]",
                                "server_type": "⚡ Server : 10Gbps High Speed (Google CDN)",
                                "download_url": resolved_cdn,
                                "file_size": ""
                            }],
                            "total_servers": 1,
                            "is_streamable": True
                        }
            except Exception as gpdl_err:
                print(f"[SCRAPER] gpdl/worker redirect unwrap warning: {gpdl_err}")

        # HBLinks URL (e.g. hblinks.lol/archives/...) — retry transient connect timeouts & resolve ALL mirrors concurrently
        if "hblinks." in url_lower:
            for hb_attempt in range(2):
                try:
                    async with AsyncSession(impersonate=impersonate, verify=False) as session:
                        hb_fetch = await cls._safe_fetch_page_or_file(session, target_url, {**headers, "Referer": norm_in}, timeout=10)
                        if hb_fetch.get("direct_file_url"):
                            return {
                                "source_url": target_url,
                                "filename": "Direct Download File",
                                "final_downloads": [{
                                    "server_name": "Download [Direct Fast CDN]",
                                    "server_type": "💾 Direct Fast CDN",
                                    "download_url": hb_fetch["direct_file_url"]
                                }],
                                "total_servers": 1,
                                "is_streamable": True
                            }
                        if hb_fetch.get("status", 0) >= 500 or not hb_fetch.get("text"):
                            raise RuntimeError(f"Empty or {hb_fetch.get('status')} response from hblinks")
                        hb_soup = BeautifulSoup(hb_fetch["text"], "html.parser")
                        base_hb = hb_fetch["url"]
                        inner_links: List[str] = []
                        for a in hb_soup.find_all("a"):
                            raw_h = (a.get("href") or "").strip()
                            if not raw_h or raw_h.startswith("#"):
                                continue
                            h = urllib.parse.urljoin(base_hb, raw_h)
                            hl = h.lower()
                            if cls._is_homepage_or_nav_url(h):
                                continue
                            if "hblinks." in hl and "/archives/" not in hl and "/file/" not in hl:
                                continue
                            if any(k in hl for k in [
                                "hubcloud", "hubdrive", "hubcdn", "hdstream4u", "pixeldrain", "workers.dev", "r2.",
                                "multicloudlinks", "multidownload", "dr1.", "linkrit", "gdflix", "gdirect",
                                "fastdl", "vcloud", "hubstream", "gamerxyt", "filepress", "buzzheavier", "gofile", "drive", "filesdl"
                            ]):
                                inner_links.append(h)

                        sub_results = await cls._resolve_candidate_urls(inner_links, impersonate, visited, _depth)
                        if sub_results:
                            return cls._merge_resolved_results(sub_results, target_url)
                        break
                except Exception as e:
                    print(f"[HBLINKS EXTRACT ERROR] (attempt {hb_attempt + 1}/2) {target_url}: {e}")
                    if hb_attempt == 0:
                        await asyncio.sleep(0.6)
            return empty_result

        # MultiCloudLinks & MultiDownload URL
        if any(k in url_lower for k in ["multicloudlinks.", "multidownload."]):
            try:
                if "multidownload." in url_lower and "/d/" in target_url:
                    return {
                        "source_url": target_url,
                        "filename": "Direct Download File",
                        "final_downloads": [{
                            "server_name": "Download [Turbo Fast CDN (Cloudflare R2)]",
                            "server_type": "💾 Direct Fast CDN",
                            "download_url": target_url,
                            "file_size": ""
                        }],
                        "total_servers": 1,
                        "is_streamable": True
                    }

                async with AsyncSession(impersonate=impersonate, verify=False) as session:
                    mcl_headers = {**headers, "Referer": "https://hblinks.lol/"}
                    mcl_fetch = await cls._safe_fetch_page_or_file(session, target_url, mcl_headers, timeout=15)
                    if mcl_fetch.get("direct_file_url"):
                        return {
                            "source_url": target_url,
                            "filename": "Direct Download File",
                            "final_downloads": [{
                                "server_name": "Download [Direct Fast CDN]",
                                "server_type": "💾 Direct Fast CDN",
                                "download_url": mcl_fetch["direct_file_url"]
                            }],
                            "total_servers": 1,
                            "is_streamable": True
                        }
                    soup = BeautifulSoup(mcl_fetch["text"], "html.parser")
                    base_mcl = mcl_fetch["url"]
                    filename = soup.title.string.replace("Download Links - ", "").replace("MultiCloud", "").strip() if soup.title else ""
                    raw_links: List[Dict[str, Any]] = []
                    sub_gateways: List[str] = []
                    for a in soup.find_all("a"):
                        raw_h = (a.get("href") or "").strip()
                        if not raw_h or raw_h.startswith("#"):
                            continue
                        h = urllib.parse.urljoin(base_mcl, raw_h)
                        t = a.get_text(" ", strip=True)
                        hl = h.lower()
                        if not h.startswith("http") or cls._is_homepage_or_nav_url(h):
                            continue
                        if any(bad in hl for bad in ["facebook", "twitter", "whatsapp", "telegram", "t.me", "about.php", "terms", "privacy", "dmca", "contact", "login", "signup"]):
                            continue

                        if "multidownload." in hl or "turbo download" in t.lower():
                            if cls.is_intermediate_url(h) and "/d/" not in hl:
                                sub_gateways.append(h)
                            else:
                                raw_links.append({
                                    "server_name": "Download [Turbo Fast CDN (R2)]",
                                    "server_type": "💾 Direct Fast CDN",
                                    "download_url": h
                                })
                        elif "pixeldra.multicloudlinks" in hl or "pixeldrain" in hl:
                            pd_m = re.search(r"pixeldrain\.(?:dev|com)/u/([a-zA-Z0-9_-]+)", h)
                            pd_h = f"https://pixeldrain.com/api/file/{pd_m.group(1)}" if pd_m else h
                            raw_links.append({
                                "server_name": "Download [Pixeldrain Fast Download]",
                                "server_type": "📦 Pixeldrain Fast Download",
                                "download_url": pd_h
                            })
                        elif cls.is_intermediate_url(h):
                            sub_gateways.append(h)
                        elif any(k in t.lower() for k in ["instant download", "direct download", "10 gbps", "mirror"]) or cls._is_direct_cdn_url(hl):
                            raw_links.append({
                                "server_name": f"Download [{t}]" if t else "Download [MultiCloud Mirror]",
                                "server_type": "⚡ Server : 10Gbps High Speed",
                                "download_url": h
                            })

                    all_results: List[Dict[str, Any]] = []
                    if raw_links:
                        all_results.append({
                            "source_url": target_url,
                            "filename": filename,
                            "final_downloads": raw_links,
                            "total_servers": len(raw_links)
                        })
                    if sub_gateways:
                        all_results.extend(await cls._resolve_candidate_urls(sub_gateways, impersonate, visited, _depth))
                    if all_results:
                        return cls._merge_resolved_results(all_results, target_url, filename)
            except Exception as mcl_err:
                print(f"[MULTICLOUDLINKS EXTRACT ERROR]: {mcl_err}")
            return empty_result

        # NexDrive URL (Vegamovies)
        if "nexdrive." in url_lower:
            try:
                async with AsyncSession(impersonate=impersonate, verify=False) as session:
                    nex_fetch = await cls._safe_fetch_page_or_file(session, target_url, headers, timeout=15)
                    if nex_fetch.get("direct_file_url"):
                        return {
                            "source_url": target_url,
                            "filename": "Direct Download File",
                            "final_downloads": [{
                                "server_name": "Download [Direct Fast CDN]",
                                "server_type": "💾 Direct Fast CDN",
                                "download_url": nex_fetch["direct_file_url"]
                            }],
                            "total_servers": 1,
                            "is_streamable": True
                        }
                    soup = BeautifulSoup(nex_fetch["text"], "html.parser")
                    base_nex = nex_fetch["url"]
                    filename = soup.title.string.strip() if soup.title else ""
                    raw_links: List[Dict[str, Any]] = []
                    sub_gateways: List[str] = []
                    for a in soup.find_all("a"):
                        raw_h = (a.get("href") or "").strip()
                        h = urllib.parse.urljoin(base_nex, raw_h) if raw_h else ""
                        t = a.get_text(" ", strip=True)
                        if not h.startswith("http") or cls._is_homepage_or_nav_url(h):
                            continue
                        if any(k in h.lower() for k in ["telegram", "t.me", "report", "facebook", "twitter", "whatsapp"]):
                            continue
                        if cls.is_intermediate_url(h):
                            sub_gateways.append(h)
                        elif cls._is_direct_cdn_url(h) or any(k in t.lower() for k in ["download", "fast", "direct", "server", "10gbps"]):
                            raw_links.append({
                                "server_name": t or "Direct Fast CDN",
                                "server_type": "💾 Direct Fast CDN",
                                "download_url": h
                            })
                    all_results = []
                    if raw_links:
                        all_results.append({
                            "source_url": target_url,
                            "filename": filename,
                            "final_downloads": raw_links,
                            "total_servers": len(raw_links)
                        })
                    if sub_gateways:
                        all_results.extend(await cls._resolve_candidate_urls(sub_gateways, impersonate, visited, _depth))
                    if all_results:
                        return cls._merge_resolved_results(all_results, target_url, filename)
            except Exception as nex_err:
                print(f"[NEXDRIVE EXTRACT ERROR]: {nex_err}")
            return empty_result

        # HubDrive / HubCDN / HDStream4u URL
        if any(k in url_lower for k in ["hubdrive.", "hubcdn.", "hdstream4u."]):
            try:
                async with AsyncSession(impersonate=impersonate, verify=False) as session:
                    hub_fetch = await cls._safe_fetch_page_or_file(session, target_url, headers, timeout=15)
                    if hub_fetch.get("direct_file_url"):
                        return {
                            "source_url": target_url,
                            "filename": "Direct Download File",
                            "final_downloads": [{
                                "server_name": "Download [Direct Fast CDN]",
                                "server_type": "💾 Direct Fast CDN",
                                "download_url": hub_fetch["direct_file_url"]
                            }],
                            "total_servers": 1,
                            "is_streamable": True
                        }
                    res_text = hub_fetch["text"]
                    soup = BeautifulSoup(res_text, "html.parser")
                    base_hub = hub_fetch["url"]
                    filename = soup.title.string.replace("HubDrive | ", "").replace("HubCDN | ", "").strip() if soup.title else ""

                    raw_links: List[Dict[str, Any]] = []
                    sub_gateways: List[str] = []

                    # 1. Check for hubcdn script redirect (e.g. reurl with ?r= base64 payload containing ?link=)
                    for m_reurl in re.finditer(r'reurl\s*=\s*["\']([^"\']+)["\']', res_text):
                        re_val = m_reurl.group(1)
                        m_r = re.search(r'[?&]r=([A-Za-z0-9+/=_-]+)', re_val)
                        if m_r:
                            try:
                                r_pad = m_r.group(1) + "=" * (-len(m_r.group(1)) % 4)
                                try:
                                    dec_r = base64.b64decode(r_pad).decode("utf-8")
                                except Exception:
                                    dec_r = base64.urlsafe_b64decode(r_pad).decode("utf-8")
                                m_link = re.search(r'[?&]link=([^"\'\s&]+)', dec_r)
                                direct_link = urllib.parse.unquote(m_link.group(1)) if m_link else None
                                if not direct_link:
                                    m_r2 = re.search(r'(https://[a-zA-Z0-9._-]+\.(?:r2\.(?:dev|cloudflarestorage\.com)|workers\.dev|googleusercontent\.com)/[^\s"\'&]+)', dec_r)
                                    if m_r2:
                                        direct_link = m_r2.group(1)
                                if direct_link and not cls._is_homepage_or_nav_url(direct_link):
                                    raw_links.append({
                                        "server_name": "Download [Cloudflare R2 Fast CDN]",
                                        "server_type": "💾 Direct Fast CDN",
                                        "download_url": direct_link
                                    })
                            except Exception as re_err:
                                print(f"[HUBCDN DECODE NOTICE]: {re_err}")

                    # 2. Check for HDStream4u / morencius download URLs
                    if "hdstream4u." in url_lower:
                        for m_dl in re.finditer(r'(https?://[^\s"\'<>]*(?:morencius\.com|hdstream4u\.com)/download/[^\s"\'<>]+)', res_text):
                            raw_links.append({
                                "server_name": "Download [HDStream4u Server]",
                                "server_type": "⚡ Fast Streaming Server",
                                "download_url": m_dl.group(1)
                            })

                    # 3. Special handling for HubDrive /packs/ pages (relative /file/... batch zip & mirrors)
                    if "hubdrive." in url_lower and "/packs/" in url_lower:
                        zip_files: List[str] = []
                        other_files: List[str] = []
                        for a in soup.find_all("a"):
                            raw_h = (a.get("href") or "").strip()
                            if not raw_h or raw_h.startswith("#"):
                                continue
                            h = urllib.parse.urljoin(base_hub, raw_h)
                            if cls._is_homepage_or_nav_url(h):
                                continue
                            if "/file/" in h.lower():
                                row = a.find_parent(["div", "li", "tr"])
                                row_text = row.get_text(" ", strip=True) if row else a.get_text(" ", strip=True)
                                ep_n = cls.extract_episode_number(row_text)
                                is_zip = bool(re.search(r'\.(?:zip|rar|7z|tar)(?:\s|$)', row_text, re.I)) or (
                                    not ep_n and bool(re.search(r'\b(?:batch|pack|complete|full\s*season)\b', row_text, re.I))
                                )
                                if is_zip:
                                    zip_files.append(h)
                                else:
                                    other_files.append(h)
                            elif any(gw in h.lower() for gw in ["hubcloud", "hubcdn", "hblinks", "multicloudlinks", "gdflix", "pixeldrain"]):
                                sub_gateways.append(h)

                        # Prefer explicit .zip/batch pack entries first; fall back to single-file pack only if only 1 file exists
                        pack_targets = zip_files + sub_gateways
                        if not pack_targets and len(other_files) == 1:
                            pack_targets = other_files
                        if pack_targets:
                            sub_results = await cls._resolve_candidate_urls(pack_targets, impersonate, visited, _depth)
                            if sub_results:
                                return cls._merge_resolved_results(sub_results, target_url, filename)

                    # 4. Collect ALL direct CDN anchors AND ALL candidate gateway mirrors (never stop at first!)
                    for a in soup.find_all("a"):
                        raw_h = (a.get("href") or "").strip()
                        if not raw_h or raw_h.startswith("#"):
                            continue
                        h = urllib.parse.urljoin(base_hub, raw_h)
                        hl = h.lower()
                        if cls._is_homepage_or_nav_url(h) or h in visited:
                            continue
                        if any(bad in hl for bad in ["telegram", "t.me", "report", "/admin", "/login", "tinyurl.com", "google.com/search", "one.one.one.one"]):
                            continue

                        if any(x in hl for x in ["r2.cloudflarestorage.com", "storage.googleapis.com", "pixeldrain", "gpdl.", "workers.dev", "r2.dev", "video-downloads.googleusercontent.com", "s3.amazonaws.com"]):
                            stype = "💾 Direct Download File (Fast CDN)"
                            sname = a.get_text(strip=True) or stype
                            if "pixeldrain" in hl:
                                stype = "📦 Pixeldrain Fast Download"
                                pd_m = re.search(r"pixeldrain\.(?:dev|com)/u/([a-zA-Z0-9_-]+)", h)
                                if pd_m:
                                    h = f"https://pixeldrain.com/api/file/{pd_m.group(1)}"
                            raw_links.append({
                                "server_name": sname,
                                "server_type": stype,
                                "download_url": h
                            })
                        elif any(gw in hl for gw in [
                            "hubcloud.", "gamerxyt.", "hubcdn.", "hdstream4u.", "hblinks.", "multicloudlinks.",
                            "multidownload.", "gdflix.", "gdirect.", "fastdl.", "vcloud.", "filepress.", "buzzheavier.", "gofile."
                        ]) or ("hubdrive." in hl and "/file/" in hl):
                            sub_gateways.append(h)

                    all_results = []
                    if raw_links:
                        all_results.append({
                            "source_url": target_url,
                            "filename": filename or "Movie Download File",
                            "final_downloads": raw_links,
                            "total_servers": len(raw_links)
                        })
                    if sub_gateways:
                        all_results.extend(await cls._resolve_candidate_urls(sub_gateways, impersonate, visited, _depth))
                    if all_results:
                        return cls._merge_resolved_results(all_results, target_url, filename)
            except Exception as hub_err:
                print(f"[HUBDRIVE/HUBCDN EXTRACT ERROR]: {hub_err}")
            return empty_result

        # HubCloud / Gamerxyt / File Gateway URL
        if not (
            any(k in url_lower for k in ["hubcloud.", "gamerxyt.", "vcloud.", "fastdl.", "fast-dl.", "gdflix.", "gdirect.", "filepress."])
            or "/drive/" in url_lower
            or "/file/" in url_lower
            or cls.is_intermediate_url(target_url)
        ):
            return empty_result

        try:
            async with AsyncSession(impersonate=impersonate, verify=False) as session:
                res1_fetch = await cls._safe_fetch_page_or_file(session, target_url, headers, timeout=15)
                if res1_fetch.get("direct_file_url"):
                    return {
                        "source_url": target_url,
                        "filename": "Direct Download File",
                        "final_downloads": [{
                            "server_name": "Download [Direct Fast CDN]",
                            "server_type": "💾 Direct Fast CDN",
                            "download_url": res1_fetch["direct_file_url"]
                        }],
                        "total_servers": 1,
                        "is_streamable": True
                    }

                final_r1_url = res1_fetch["url"]
                r1_text = res1_fetch["text"]
                if "search-recover.php" in final_r1_url.lower() and (
                    "invalid from_ac token" in r1_text.lower() or "search is disabled" in r1_text.lower()
                ):
                    print(f"[SCRAPER] HubCloud link removed / search-recover disabled: {final_r1_url}")
                    return {
                        "source_url": final_r1_url,
                        "filename": "HubCloud - File Search",
                        "final_downloads": [],
                        "total_servers": 0
                    }

                soup1 = BeautifulSoup(r1_text, "html.parser")
                filename = soup1.title.string.strip() if soup1.title else "Movie Download File"

                gen_links: List[str] = []
                for a in soup1.find_all("a"):
                    raw_h = (a.get("href") or "").strip()
                    if not raw_h or raw_h.startswith("#"):
                        continue
                    abs_h = urllib.parse.urljoin(final_r1_url, raw_h)
                    hl = abs_h.lower()
                    t_low = a.get_text(" ", strip=True).lower()
                    if ("hubcloud.php" in hl or ("token=" in hl and not cls._is_direct_cdn_url(hl)) or "generate direct download" in t_low) and abs_h not in gen_links:
                        gen_links.append(abs_h)

                raw_downloads: List[Dict[str, Any]] = []
                sub_gateways: List[str] = []

                async def _scan_page_anchors(page_soup: BeautifulSoup, page_url: str):
                    pending_probing: List[Tuple[str, str, str]] = []
                    for a in page_soup.find_all("a"):
                        raw_href = (a.get("href") or "").strip()
                        if not raw_href or raw_href.startswith("#"):
                            continue
                        href = urllib.parse.urljoin(page_url, raw_href)
                        text = a.get_text(" ", strip=True)
                        href_lower = href.lower()
                        text_lower = text.lower()
                        if not href.startswith("http") or cls._is_homepage_or_nav_url(href):
                            continue
                        if any(k in href_lower for k in [
                            "telegram", "t.me", "report", "snvhost.com", "google.com/search",
                            "tinyurl.com", "bit.ly", "/admin", "/login", "one.one.one.one", "hubcloud.fans"
                        ]):
                            continue
                        if "hubcloud.php" in href_lower or href in gen_links:
                            continue

                        if ("pixel.hubcloud" in href_lower or "gpdl." in href_lower or "10gbps" in text_lower or "pixelserver" in text_lower or (".workers.dev" in href_lower and "id=" in href_lower)) and ("id=" in href_lower or "pixel" in href_lower or "dl.php" in href_lower):
                            pending_probing.append(("pixel", href, text))
                            continue

                        # Handle Pixeldrain /u/ID -> /api/file/ID
                        if "pixeldrain" in href_lower:
                            pd_m = re.search(r"pixeldrain\.(?:dev|com)/u/([a-zA-Z0-9_-]+)", href)
                            pd_url = f"https://pixeldrain.com/api/file/{pd_m.group(1)}" if pd_m else href
                            raw_downloads.append({
                                "server_name": text or "Download [Pixeldrain Fast Download]",
                                "server_type": "📦 Pixeldrain Fast Download",
                                "download_url": pd_url
                            })
                            continue

                        # Handle Workers / R2 / Google CDN / Direct CDN streams
                        if cls._is_direct_cdn_url(href_lower):
                            raw_downloads.append({
                                "server_name": text or "Download [Direct Fast CDN]",
                                "server_type": "💾 Direct Fast CDN",
                                "download_url": href
                            })
                            continue

                        # Sub-gateway mirror on HubCloud page (hubdrive, hubcdn, hblinks, another hubcloud, etc.)
                        if cls.is_intermediate_url(href) and href not in visited and href != page_url:
                            sub_gateways.append(href)
                            continue

                        # Catch-all for renamed download server buttons (FSL, ZipDisk, Buzz, Mirror, etc.) via concurrent header redirect check
                        if any(k in text_lower for k in ["download", "fsl", "server", "zipdisk", "direct", "10gbps", "mirror", "buzz", "instant"]):
                            pending_probing.append(("catchall", href, text))

                    async def _probe_anchor(kind: str, probe_href: str, probe_text: str):
                        try:
                            probe_res = await cls._safe_fetch_page_or_file(session, probe_href, {**headers, "Referer": page_url}, timeout=6)
                            if probe_res.get("direct_file_url"):
                                raw_downloads.append({
                                    "server_name": probe_text or ("Download [Server : 10Gbps High Speed]" if kind == "pixel" else "Download [Direct Mirror]"),
                                    "server_type": "⚡ Server : 10Gbps High Speed (Google CDN)" if kind == "pixel" else "💾 Direct Fast CDN",
                                    "download_url": probe_res["direct_file_url"]
                                })
                                return
                            if kind == "pixel":
                                p_url = probe_res["url"]
                                g_link = None
                                if "link=" in p_url:
                                    g_link = urllib.parse.unquote(p_url.split("link=", 1)[1].split("&", 1)[0])
                                else:
                                    m_g = re.search(r'(https://video-downloads\.googleusercontent\.com/[^\s"\'<>]+|https://[^\s"\'<>]+(?:\.workers\.dev|\.r2\.cloudflarestorage\.com|\.r2\.dev)/[^\s"\'<>]+)', probe_res["text"])
                                    if m_g:
                                        g_link = m_g.group(1)
                                if g_link and g_link.startswith("http") and not cls._is_homepage_or_nav_url(g_link):
                                    raw_downloads.append({
                                        "server_name": probe_text or "Download [Server : 10Gbps High Speed]",
                                        "server_type": "⚡ Server : 10Gbps High Speed (Google CDN)",
                                        "download_url": g_link
                                    })
                        except Exception as pe:
                            if kind == "pixel":
                                print(f"[PIXEL RESOLVE ERROR]: {pe}")

                    if pending_probing:
                        await asyncio.gather(*[_probe_anchor(k, h, t) for k, h, t in pending_probing[:8]], return_exceptions=True)

                # Always inspect soup1 itself first
                await _scan_page_anchors(soup1, final_r1_url)

                # Also fetch & scan ALL generated download link pages concurrently (never block on a binary redirect)
                if gen_links:
                    gen_headers = {**headers, "Referer": target_url}
                    gen_responses = await asyncio.gather(
                        *[cls._safe_fetch_page_or_file(session, gl, gen_headers, timeout=15) for gl in gen_links[:5]],
                        return_exceptions=True
                    )
                    for r2 in gen_responses:
                        if isinstance(r2, Exception) or not isinstance(r2, dict):
                            continue
                        if r2.get("direct_file_url"):
                            raw_downloads.append({
                                "server_name": "Download [Direct Fast CDN]",
                                "server_type": "💾 Direct Fast CDN",
                                "download_url": r2["direct_file_url"]
                            })
                            continue
                        s2 = BeautifulSoup(r2["text"], "html.parser")
                        await _scan_page_anchors(s2, r2["url"])

                # Filter out broken/expired/404 upstream streams without downloading file payloads
                async def _check_dl(dl: Dict[str, Any]) -> Optional[Dict[str, Any]]:
                    dl_url = dl.get("download_url", "")
                    if not dl_url or cls._is_homepage_or_nav_url(dl_url):
                        return None
                    if "pixeldrain.com" in dl_url.lower():
                        try:
                            chk = await session.get(dl_url, headers={"Range": "bytes=0-0"}, allow_redirects=True, timeout=4)
                            if chk.status_code in (404, 410):
                                print(f"[SCRAPER] Upstream Pixeldrain file is dead ({chk.status_code}): {dl_url}")
                                return None
                        except Exception as p_err:
                            print(f"[SCRAPER] Pixeldrain health check failed: {p_err}")
                            return None
                    return dl

                checked = await asyncio.gather(*[_check_dl(dl) for dl in raw_downloads])
                verified_downloads = [dl for dl in checked if dl is not None]

                all_results: List[Dict[str, Any]] = []
                if verified_downloads:
                    all_results.append({
                        "source_url": target_url,
                        "filename": filename,
                        "final_downloads": verified_downloads,
                        "total_servers": len(verified_downloads)
                    })
                if sub_gateways:
                    all_results.extend(await cls._resolve_candidate_urls(sub_gateways, impersonate, visited, _depth))
                if all_results:
                    return cls._merge_resolved_results(all_results, target_url, filename)
        except Exception as e:
            print(f"[EXTRACT FINAL DOWNLOADS ERROR]: {e}")

        return empty_result

    # ─────────────────────────────────────────────────────────────
    # CONNECTIVITY & SOURCE TESTER
    # ─────────────────────────────────────────────────────────────

    @classmethod
    async def test_source_connectivity(
        cls,
        url: str,
        source_type: str = "generic",
        impersonate: str = DEFAULT_IMPERSONATE
    ) -> Dict[str, Any]:
        """Tests live HTTP connectivity, response latency, and active working domain for any source."""
        start = time.time()
        headers = cls._get_browser_headers()
        async with AsyncSession(impersonate=impersonate, verify=False) as session:
            try:
                res = await session.get(url, headers=headers, timeout=12)
                elapsed_ms = int((time.time() - start) * 1000)
                if res.status_code == 200:
                    return {
                        "ok": True,
                        "success": True,
                        "status": "online",
                        "statusCode": res.status_code,
                        "latencyMs": elapsed_ms,
                        "latency_ms": elapsed_ms,
                        "finalUrl": str(res.url),
                        "message": f"Source responsive ({elapsed_ms}ms)"
                    }
                else:
                    return {
                        "ok": False,
                        "success": False,
                        "status": "warning",
                        "statusCode": res.status_code,
                        "latencyMs": elapsed_ms,
                        "latency_ms": elapsed_ms,
                        "finalUrl": str(res.url),
                        "message": f"HTTP {res.status_code}"
                    }
            except Exception as e:
                elapsed_ms = int((time.time() - start) * 1000)
                return {
                    "ok": False,
                    "success": False,
                    "status": "offline",
                    "latencyMs": elapsed_ms,
                    "latency_ms": elapsed_ms,
                    "message": str(e)
                }

    @staticmethod
    def _clean_zero_width(text: str) -> str:
        return re.sub(r"[\u200b\u200c\u200d\ufeff]", "", text or "")

    @classmethod
    def _normalize_tokens(cls, raw: str) -> List[str]:
        s = cls._clean_zero_width(raw or "").lower()
        s = unicodedata.normalize("NFKD", s)
        s = "".join(ch for ch in s if not unicodedata.combining(ch))
        s = re.sub(r"['’`]s\b", "s", s)
        s = re.sub(r"['’`]", "", s)
        s = re.sub(r"[&+]", " and ", s)
        s = re.sub(r"[^a-z0-9]+", " ", s).strip()
        return [tok for tok in s.split() if tok]

    @classmethod
    def _strip_release_metadata(cls, post_title: str) -> Tuple[str, Optional[int], bool]:
        """Extracts core media title, release year, and series flag from a noisy scraper release title."""
        text = cls._clean_zero_width(post_title or "").strip()
        text = re.sub(r"^download\s+", "", text, flags=re.I)

        is_series_post = bool(
            re.search(
                r"\b(?:season\s*\d+|s\d{1,2}\s*[ ._-]?\s*e\d{1,3}|s\d{1,2}\b|all\s+episodes|complete\s+season|web[\s-]*series)\b",
                text,
                flags=re.I,
            )
        )

        # Extract 4-digit release year before resolution strings (1900-2099)
        cand_year: Optional[int] = None
        year_matches = re.findall(r"(?<!\d)(19\d{2}|20\d{2})(?!\d)", text)
        for ym in year_matches:
            val = int(ym)
            if 1940 <= val <= 2035 and val not in (1080, 2160):
                cand_year = val
                break

        # Trim everything from year/season/resolution/codec/language markers onward
        core = re.split(
            r"(?i)(?:\(\s*(?:19\d{2}|20\d{2})\s*\)|\(\s*season\s*\d+|\bseason\s*\d+\b|\bs\d{1,2}(?:e\d{1,3})?\b|\b(?:2160p|4k|1080p|720p|480p|360p|ds4k|web[- ]?dl|webrip|hdrip|bluray|brrip|dvdrip|hq[- ]?hdtc|hdtc|hdts|camrip|predvd|hevc|x264|x265|uncensored|extended|full\s*movie|hindi|english|dual\s*audio|multi\s*audio)\b|\[|\{)",
            text,
            maxsplit=1,
        )[0].strip()

        # Also remove trailing bare 4-digit year from core (e.g. "Afsar 2018")
        if cand_year:
            core = re.sub(rf"\b{cand_year}\b\s*$", "", core).strip()
        core = core.strip(" -:|–—/")

        return (core or text), cand_year, is_series_post

    @classmethod
    def _does_post_match_media(cls, post_title: str, item: Dict[str, Any]) -> bool:
        if not post_title:
            return False

        media_type = (item.get("mediaType") or "movie").lower()
        core_post, cand_year, is_series_post = cls._strip_release_metadata(post_title)

        # Movies must never falsely match series season packs
        if media_type == "movie" and is_series_post:
            return False

        # Year sanity validation
        target_year: Optional[int] = None
        ott_year: Optional[int] = None
        try:
            y_str = str(item.get("year") or "").strip()[:4]
            if y_str.isdigit():
                target_year = int(y_str)
        except Exception:
            pass
        try:
            oy_str = str(item.get("ottYear") or "").strip()[:4]
            if oy_str.isdigit():
                ott_year = int(oy_str)
        except Exception:
            pass

        if cand_year is not None:
            if media_type == "series":
                min_yr = (target_year - 1) if target_year else 1980
                max_yr = max(target_year or 0, ott_year or 0, 2027) + 1
                if cand_year < min_yr or cand_year > max_yr:
                    return False
                # If a year-only post like "The Family Man (2000)" doesn't look like a series, reject returning older shows mismatching
                if not is_series_post and target_year and abs(cand_year - target_year) > 1 and (not ott_year or abs(cand_year - ott_year) > 1):
                    return False
            else:
                year_ok = False
                if target_year and abs(cand_year - target_year) <= 1:
                    year_ok = True
                if ott_year and abs(cand_year - ott_year) <= 1:
                    year_ok = True
                if (target_year or ott_year) and not year_ok:
                    return False

        cand_tokens = cls._normalize_tokens(core_post)
        full_post_tokens = cls._normalize_tokens(post_title)
        if not cand_tokens:
            return False
        cand_token_set = set(cand_tokens)
        full_token_set = set(full_post_tokens)

        candidate_titles = [item.get("title") or ""]
        if item.get("originalTitle") and item.get("originalTitle") != item.get("title"):
            candidate_titles.append(item.get("originalTitle") or "")

        stop_articles = {"a", "an", "the"}

        for raw_target in candidate_titles:
            t_tokens = cls._normalize_tokens(raw_target)
            if not t_tokens:
                continue

            # All non-trivial target tokens must exist inside candidate title (prevents partial matches like 'Gift' -> 'Fraggle Rock: A Holiday Gift')
            req_tokens = [tok for tok in t_tokens if tok not in stop_articles]
            if not req_tokens:
                req_tokens = t_tokens

            # Match exact cleaned sequence OR token inclusion + high token coverage
            if cand_tokens == t_tokens:
                return True

            if all(tok in cand_token_set for tok in req_tokens):
                coverage = len(t_tokens) / max(1, len(cand_tokens))
                # High coverage avoids matching spin-offs/completely different movies that happen to contain a 1-word title
                min_coverage = 0.72 if len(req_tokens) <= 2 else 0.65
                if coverage >= min_coverage:
                    return True

            # Handle cases where scraper placed subtitle right before resolution marker and got trimmed vs full title
            if len(req_tokens) >= 3 and all(tok in full_token_set for tok in req_tokens):
                # Require prefix alignment in cand_tokens for safety
                if len(cand_tokens) >= len(req_tokens) and cand_tokens[:len(req_tokens)] == req_tokens:
                    return True

        return False

    @classmethod
    async def _get_modlist_recent_feed(cls, impersonate: str = DEFAULT_IMPERSONATE) -> List[Dict[str, str]]:
        cached = _recent_feed_cache.get("modlist")
        now = time.time()
        if cached and now - cached[0] < RECENT_FEED_TTL:
            return cached[1]

        mirrors = await cls.get_modlist_mirrors(impersonate=impersonate)
        headers = cls._get_browser_headers()
        entries: List[Dict[str, str]] = []
        seen: Set[str] = set()

        async def scrape_recent(name: str, domain: str):
            found: List[Dict[str, str]] = []
            async with AsyncSession(impersonate=impersonate, verify=False) as session:
                for page_num in (1, 2):
                    try:
                        url = domain.rstrip("/") + ("/" if page_num == 1 else f"/page/{page_num}/")
                        res = await session.get(url, headers=headers, timeout=8)
                        if res.status_code != 200:
                            continue
                        soup = BeautifulSoup(res.text, "html.parser")
                        for c in soup.select("article, .post-item, .latest-post, div.blog-post, .entry-title a"):
                            a = c if c.name == "a" else c.find("a")
                            if not a:
                                continue
                            href = a.get("href", "")
                            if not href or any(k in href.lower() for k in ["/category/", "/tag/", "/author/", "/page/", "#", "/genre/"]):
                                continue
                            title = a.get("title") or a.get_text(strip=True) or ""
                            if len(title) >= 5:
                                found.append({"title": title, "url": href, "source": name})
                    except Exception:
                        continue
            return found

        batches = await asyncio.gather(
            scrape_recent("UHDMovies", mirrors.get("uhdmovies", "https://uhdmovies.my")),
            scrape_recent("MoviesMod", mirrors.get("moviesmod", "https://moviesmod.ai.in")),
            scrape_recent("MoviesLeech", mirrors.get("moviesleech", "https://moviesleech.club")),
            return_exceptions=True,
        )
        for batch in batches:
            if isinstance(batch, list):
                for entry in batch:
                    u = entry.get("url") or ""
                    if u and u not in seen:
                        seen.add(u)
                        entries.append(entry)

        _recent_feed_cache["modlist"] = (now, entries)
        return entries

    @classmethod
    async def check_batch_availability(
        cls,
        items: List[Dict[str, Any]],
        sources: Optional[List[Dict[str, Any]]] = None,
        deep_check: bool = False,
        impersonate: str = DEFAULT_IMPERSONATE,
    ) -> Dict[str, Dict[str, Any]]:
        """
        High-speed batched availability verifier across enabled scrapers.
        Uses Pingora Typesense /multi_search for HDHub4u, recent feed cache + bounded search for Modlist/Vegamovies.
        """
        if not items:
            return {}

        enabled_types: Set[str] = set()
        vega_domain = VEGAMOVIES_BASE_DOMAIN
        if sources:
            for s in sources:
                if s.get("enabled", True):
                    stype = str(s.get("type", "")).lower()
                    if stype in ("hdhub4u", "modlist", "vegamovies"):
                        enabled_types.add(stype)
                        if stype == "vegamovies" and (s.get("base_url") or s.get("baseUrl")):
                            vega_domain = str(s.get("base_url") or s.get("baseUrl")).strip().rstrip("/")
        else:
            enabled_types = {"hdhub4u", "modlist", "vegamovies"}

        sources_sig = ",".join(sorted(enabled_types)) + (f"|{vega_domain}" if "vegamovies" in enabled_types else "")
        now = time.time()
        results: Dict[str, Dict[str, Any]] = {}
        uncached: List[Dict[str, Any]] = []

        for item in items:
            key = str(item.get("key") or f"{item.get('mediaType', 'movie')}:{item.get('title', '')}:{item.get('year', '')}")
            norm_cache_key = f"{sources_sig}|{(item.get('mediaType') or 'movie').lower()}|{re.sub(r'[^a-z0-9]', '', (item.get('title') or '').lower())}|{item.get('year') or ''}|{item.get('ottYear') or ''}"
            cached = _availability_cache.get(norm_cache_key)
            if cached:
                ttl = AVAILABILITY_FOUND_TTL if cached[1].get("available") else AVAILABILITY_MISS_TTL
                if now - cached[0] < ttl:
                    results[key] = cached[1]
                    continue
            uncached.append({**item, "_reqKey": key, "_cacheKey": norm_cache_key})

        if not uncached:
            return results

        if not enabled_types:
            for item in uncached:
                res_obj = {"available": False, "matchedSources": []}
                results[item["_reqKey"]] = res_obj
                _availability_cache[item["_cacheKey"]] = (now, res_obj)
            return results

        matched_map: Dict[str, Dict[str, Any]] = {}

        # Step 1: HDHub4u Pingora Typesense /multi_search batch query (checks up to 40 items per POST in ~0.3-0.8s)
        if "hdhub4u" in enabled_types:
            try:
                base_domain = await cls.get_active_domain(impersonate=impersonate)
                pingora_headers = {
                    "Accept": "*/*",
                    "Content-Type": "application/json",
                    "Origin": base_domain,
                    "Referer": f"{base_domain}/",
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                }
                async with AsyncSession(impersonate=impersonate, verify=False) as session:
                    chunk_size = 35
                    for idx in range(0, len(uncached), chunk_size):
                        chunk = uncached[idx:idx + chunk_size]
                        searches_payload = []
                        for it in chunk:
                            clean_q = re.sub(r"[#&$]+", " ", str(it.get("title") or "")).strip()
                            if not clean_q:
                                clean_q = str(it.get("originalTitle") or "movie").strip()
                            searches_payload.append({
                                "collection": "post",
                                "q": clean_q,
                                "query_by": "post_title",
                                "per_page": 8,
                                "highlight_fields": "none",
                                "include_fields": "post_title,permalink,url,post_name,category,post_date,imdb_id",
                            })
                        try:
                            r = await session.post(
                                "https://search.pingora.fyi/multi_search",
                                json={"searches": searches_payload},
                                headers=pingora_headers,
                                timeout=10,
                            )
                            if r.status_code == 200:
                                parsed = _safe_response_json(r, {})
                                batch_res = parsed.get("results", []) if isinstance(parsed, dict) else []
                                for it, qres in zip(chunk, batch_res):
                                    hits = qres.get("hits", []) if isinstance(qres, dict) else []
                                    for h in hits:
                                        doc = h.get("document", {})
                                        post_title = doc.get("post_title") or doc.get("name") or ""
                                        if cls._does_post_match_media(post_title, it):
                                            matched_map[it["_reqKey"]] = {
                                                "available": True,
                                                "matchedSources": ["HDHub4u"],
                                                "sampleTitle": post_title,
                                            }
                                            break
                        except Exception as e:
                            print(f"[AVAILABILITY PINGORA BATCH WARN]: {e}")
            except Exception as e:
                print(f"[AVAILABILITY HDHUB4U WARN]: {e}")

        # Step 2: Check Modlist recent homepage index in 0ms for remaining unresolved items
        remaining = [it for it in uncached if it["_reqKey"] not in matched_map]
        if remaining and "modlist" in enabled_types:
            try:
                mod_feed = await cls._get_modlist_recent_feed(impersonate=impersonate)
                if mod_feed:
                    for it in remaining:
                        for post in mod_feed:
                            if cls._does_post_match_media(post.get("title", ""), it):
                                matched_map[it["_reqKey"]] = {
                                    "available": True,
                                    "matchedSources": [post.get("source") or "Modlist"],
                                    "sampleTitle": post.get("title", ""),
                                }
                                break
            except Exception as e:
                print(f"[AVAILABILITY MODLIST FEED WARN]: {e}")

        # Step 3: Deep HTML search ONLY when requested (e.g. search mode or when HDHub4u is disabled)
        remaining = [it for it in uncached if it["_reqKey"] not in matched_map]
        if remaining and (deep_check or "hdhub4u" not in enabled_types) and ("modlist" in enabled_types or "vegamovies" in enabled_types):
            sem = asyncio.Semaphore(4)
            target_subset = remaining[:15]

            async def check_one_html(it: Dict[str, Any]):
                q = str(it.get("title") or "").strip()
                if not q:
                    return
                async with sem:
                    tasks = []
                    if "modlist" in enabled_types:
                        tasks.append(cls.search_modlist(q, impersonate=impersonate))
                    if "vegamovies" in enabled_types:
                        async def _vega():
                            r = await cls.search_vegamovies(q, domain=vega_domain, impersonate=impersonate)
                            if not r and vega_domain.rstrip("/") != VEGAMOVIES_BASE_DOMAIN.rstrip("/"):
                                r = await cls.search_vegamovies(q, domain=VEGAMOVIES_BASE_DOMAIN, impersonate=impersonate)
                            return r
                        tasks.append(_vega())
                    try:
                        res_lists = await asyncio.wait_for(asyncio.gather(*tasks, return_exceptions=True), timeout=7.0)
                        for rlist in res_lists:
                            if isinstance(rlist, list):
                                for hit in rlist:
                                    post_title = hit.get("title") or hit.get("name") or ""
                                    if cls._does_post_match_media(post_title, it):
                                        matched_map[it["_reqKey"]] = {
                                            "available": True,
                                            "matchedSources": [hit.get("source") or "Scraper"],
                                            "sampleTitle": post_title,
                                        }
                                        return
                    except Exception:
                        pass

            await asyncio.gather(*[check_one_html(it) for it in target_subset], return_exceptions=True)

        # Finalize cache (cap at 5000 entries cleanly)
        if len(_availability_cache) > 5000:
            oldest_keys = sorted(_availability_cache.keys(), key=lambda k: _availability_cache[k][0])[:1000]
            for ok in oldest_keys:
                _availability_cache.pop(ok, None)

        cache_time = time.time()
        for it in uncached:
            res_obj = matched_map.get(it["_reqKey"]) or {"available": False, "matchedSources": []}
            results[it["_reqKey"]] = res_obj
            _availability_cache[it["_cacheKey"]] = (cache_time, res_obj)

        return results

    # Legacy method aliases for backward compatibility
    get_movie_page_details = get_movie_details
    scrape_movie_page = get_movie_details
    search_movies = search_hdhub4u
    resolve_movie_direct_downloads = extract_final_download_links
