# Third-party notices

The source code in this repository is released under the MIT licence (see
`LICENSE`). The following third-party component is distributed in the
`hdhomerun-api` container image and keeps its own licence.

## libhdhomerun and hdhomerun_config

- Copyright (c) Silicondust USA Inc. <https://www.silicondust.com>
- Licence: GNU Lesser General Public License, version 2.1 or later
  (`licenses/LGPL-2.1.txt`; in the image under `/usr/share/doc/libhdhomerun-web/`)
- Source code: <https://github.com/Silicondust/libhdhomerun>
- Binaries come from the base image `lferrarotti74/libhdhomerun-docker`
  (build recipe: <https://github.com/lferrarotti74/LibHdHomerun-Docker>).

The API service only runs `hdhomerun_config` as a separate program; it does not
modify or link against the library. You may replace `libhdhomerun.so` and
`hdhomerun_config` in the image (directory `/libhdhomerun`) with your own build.

This project is not affiliated with or endorsed by Silicondust. HDHomeRun is a
trademark of its owner.

Other dependencies (Python and npm packages, base images) are distributed under
their respective licences.
