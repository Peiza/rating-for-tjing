#!/usr/bin/env python3
"""Bygger userscriptet och tilläggets mobil.js, så att det bara finns en kod att underhålla.

Kör: python3 userscript/bygg.py
"""
import json
import re
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
KALLA = ROT / 'tillagg'
MAL = ROT / 'userscript'
NAMN = 'rating-plus-for-tjing'
ADRESS = 'https://raw.githubusercontent.com/Peiza/rating-for-tjing/main/userscript/' + NAMN

las = lambda f: (KALLA / f).read_text(encoding='utf-8')
version = json.loads(las('manifest.json'))['version']
text = {s: json.loads(las(f'_locales/{s}/messages.json')) for s in ('en', 'sv')}

huvud = f"""// ==UserScript==
// @name         {text['en']['namn']['message']}
// @description  {text['en']['beskrivning']['message']}
// @description:sv  {text['sv']['beskrivning']['message']}
// @namespace    https://github.com/Peiza/rating-for-tjing
// @author       Peiza
// @version      {version}
// @match        https://tjing.se/*
// @run-at       document-end
// @inject-into  content
// @noframes
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.addStyle
// @homepageURL  https://github.com/Peiza/rating-for-tjing
// @supportURL   https://github.com/Peiza/rating-for-tjing/issues
// @updateURL    {ADRESS}.meta.js
// @downloadURL  {ADRESS}.user.js
// ==/UserScript==
"""

html = las('installningar.html')
stil = re.search(r'<style>(.*?)</style>', html, re.S).group(1)
kropp = re.search(r'<body>(.*?)<script', html, re.S).group(1).strip()
stil = stil.replace(':root', ':host').replace('body {', '.ruta {')

js = lambda s: json.dumps(s, ensure_ascii=False).replace('</', '<\\/')
mall = (Path(__file__).parent / 'skal.js').read_text(encoding='utf-8')
delar = {
    'CSS': js(las('innehall.css')), 'STIL': js(stil), 'KROPP': js(kropp),
    'KOLUMNER': las('kolumner.js'), 'INNEHALL': las('innehall.js'), 'INSTALLNINGAR': las('installningar.js'),
}
fyll = lambda s: re.sub(r'/\*=(\w+)=\*/', lambda m: delar[m.group(1)], s)
delar['PANEL'] = fyll((Path(__file__).parent / 'panel.js').read_text(encoding='utf-8'))
kod = fyll(mall)

# Samma knapp och ruta till tillägget, för Edge och Firefox på mobilen
(KALLA / 'mobil.js').write_text("""// Byggd av userscript/bygg.py av panel.js och installningar.*. Ändra där, inte här.
(() => {
'use strict';
if (!/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) return;

""" + delar['PANEL'] + "})();\n", encoding='utf-8')

(MAL / f'{NAMN}.user.js').write_text(huvud + '\n' + kod, encoding='utf-8')
(MAL / f'{NAMN}.meta.js').write_text(huvud, encoding='utf-8')
print(version, len(kod))
