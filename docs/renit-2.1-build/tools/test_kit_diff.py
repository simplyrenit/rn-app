#!/usr/bin/env python3
"""Checks for the ENG-440-B diff-tool changes. Run: tools/.venv/bin/python tools/test_kit_diff.py (no device needed).

- kit_diff.wait_kitbox reads DevKit's KITBOX line as Metro logs it, and keeps only its own platform's line.
- frame_diff.wait_log waits for its own platform's tagged fixture line, and `<id>` never matches `<id>.s360`.
- frame_diff's `id@B[:H]` arguments.
"""
import os, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import frame_diff  # noqa: E402
import kit_diff  # noqa: E402

# As Metro wrote it on the simulator (ENG-440-B B17 repro; see README "DevKit").
KITBOX_IOS = (' LOG  KITBOX {"item":"2071:14418","variant":"Type=Back+Title","platform":"ios","ref_box":"24,24,390,56",'
              '"app_box":"0,71,390,56","ref_bg":"#F5F5F7","args":"--ref ../figma/00/2071-14418.png --ref-box 24,24,390,56 '
              '--app-box 0,71,390,56 --ref-bg \'#F5F5F7\'"}\n')
KITBOX_ANDROID = KITBOX_IOS.replace('"platform":"ios"', '"platform":"android"').replace('0,71,390,56', '0,57,390,56')


def log_of(*lines):
    f = tempfile.NamedTemporaryFile('w', delete=False, suffix='.log')
    f.write(''.join(lines))
    f.close()
    return f.name


def main():
    log = log_of(' LOG  [network] noise\n', KITBOX_ANDROID, KITBOX_IOS)
    box = kit_diff.wait_kitbox(log, 0, '2071:14418', 'ios', timeout=1)
    assert box and box['app_box'] == '0,71,390,56', box
    box = kit_diff.wait_kitbox(log, 0, '2071:14418', 'android', timeout=1)
    assert box and box['app_box'] == '0,57,390,56', box
    assert kit_diff.wait_kitbox(log, 0, '2071:14467', 'ios', timeout=1) is None
    assert kit_diff.wait_kitbox(log_of(KITBOX_ANDROID), 0, '2071:14418', 'ios', timeout=1) is None

    log = log_of(' LOG  [design-fixture] on: 2095:23972.s360 (ios)\n', ' LOG  [design-fixture] on: 2095:23972 (android)\n')
    assert frame_diff.wait_log(log, 0, '2095:23972', 'ios', timeout=1) is None
    assert frame_diff.wait_log(log, 0, '2095:23972', 'android', timeout=1) == 'on'
    log = log_of(' WARN  [design-fixture] no fixture for 2089:1 (ios); fixtures are off\n')
    assert frame_diff.wait_log(log, 0, '2089:1', 'ios', timeout=1) == 'missing'
    assert frame_diff.wait_log(log, 0, '2089:1', 'android', timeout=1) is None

    assert frame_diff.parse_frame_arg('2089-22073') == ('2089:22073', None)
    assert frame_diff.parse_frame_arg('2089:22073@113') == ('2089:22073', (113.0, None))
    assert frame_diff.parse_frame_arg('2168-31080@85:1186') == ('2168:31080', (85.0, 1186.0))
    assert frame_diff.parse_frame_arg('2089:22073@0') == ('2089:22073', (0.0, None))
    # A frame with a bottom bar: automatic, overridden, and no split.
    fj = os.path.join(HERE, '../figma/01/2083-14468.json')
    auto, b, ref_bottom = frame_diff.split_args(fj, None)
    assert b and auto == ['--split-bottom', f'{b:g}', '--ref-bottom', f'{ref_bottom:g}'], auto
    assert frame_diff.split_args(fj, (113.0, None))[0] == ['--split-bottom', '113', '--ref-bottom', f'{ref_bottom:g}']
    assert frame_diff.split_args(fj, (0.0, None))[0] == []
    assert frame_diff.split_args(fj, (85.0, 1186.0))[0] == ['--ref-height', '1186', '--split-bottom', '85', '--ref-bottom', f'{ref_bottom:g}']
    print('ok')


if __name__ == '__main__':
    main()
