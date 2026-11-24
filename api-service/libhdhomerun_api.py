import asyncio
import subprocess
from typing import List, Optional, Dict
import os
import re
import json

class HDHomeRunCLI:
    def __init__(self, binary: Optional[str] = None):
        env_bin = os.getenv("HDHOMERUN_BIN")
        candidates = [binary, env_bin, "/libhdhomerun/hdhomerun_config", "hdhomerun_config"]
        # Prefer explicit paths that exist; fall back to name for PATH lookup
        for c in candidates:
            if c and os.path.isabs(c) and os.path.exists(c):
                self.binary = c
                break
        else:
            # Use last candidate (name) to let exec resolve via PATH
            self.binary = candidates[-1]

    async def _run(self, args: List[str], timeout: int = 10) -> str:
        proc = await asyncio.create_subprocess_exec(
            self.binary, *args,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        try:
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout)
        except asyncio.TimeoutError:
            proc.kill()
            raise
        if proc.returncode != 0:
            raise RuntimeError(f"hdhomerun_config error: {stderr.decode().strip()}")
        return stdout.decode()

    async def _run_raw(self, args: List[str], timeout: int = 10) -> Dict[str, object]:
        proc = await asyncio.create_subprocess_exec(
            self.binary, *args,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        try:
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout)
            return {
                "returncode": proc.returncode,
                "stdout": stdout.decode(),
                "stderr": stderr.decode(),
                "timeout": False,
            }
        except asyncio.TimeoutError:
            proc.kill()
            return {
                "returncode": None,
                "stdout": "",
                "stderr": "timeout",
                "timeout": True,
            }

    async def discover(self, ip: Optional[str] = None) -> List[Dict[str, str]]:
        # Use raw runner and treat errors as empty discovery (bridge networking may block broadcasts)
        args = ["discover"]
        if ip:
            args.append(ip)
        res = await self._run_raw(args)
        if res.get("timeout"):
            return []
        out = res.get("stdout", "")
        devices: List[Dict[str, str]] = []
        for line in out.splitlines():
            # Example: "hdhomerun device 12345678 found at 192.168.1.10"
            parts = line.strip().split()
            if len(parts) >= 6 and parts[0] == "hdhomerun" and parts[1] == "device":
                devices.append({
                    "id": parts[2],
                    "ip": parts[-1]
                })
        # If return code was non-zero but no devices parsed, treat as empty list
        if res.get("returncode") != 0 and not devices:
            return []
        return devices

    async def get_tuner_status(self, device: str, tuner: int) -> Dict[str, str]:
        out = await self._run([device, "get", f"/tuner{tuner}/status"])
        status: Dict[str, str] = {}
        # Typical output: "ch=... lock=... ss=... snq=... seq=... bps=... pps=..."
        # Parse key=value pairs, handling single-line or multi-line formats.
        for line in out.splitlines():
            parts = line.strip().split()
            for p in parts:
                if "=" in p:
                    k, v = p.split("=", 1)
                    status[k.strip()] = v.strip()
        return status

    async def set_channel(self, device: str, tuner: int, channel: str) -> str:
        return await self._run([device, "set", f"/tuner{tuner}/channel", channel])

    async def get_channelscan(self, device: str, tuner: int) -> str:
        return await self._run([device, "get", f"/tuner{tuner}/channelscan"])

    async def start_channelscan(self, device: str, tuner: int) -> str:
        return await self._run([device, "set", f"/tuner{tuner}/channelscan", "start"])

    async def stop_channelscan(self, device: str, tuner: int) -> str:
        return await self._run([device, "set", f"/tuner{tuner}/channelscan", "stop"])

    def binary_info(self) -> Dict[str, object]:
        path = self.binary
        exists = bool(path) and os.path.exists(path)
        is_exec = exists and os.access(path, os.X_OK)
        lib_path = "/libhdhomerun/libhdhomerun.so"
        return {
            "binary": path,
            "exists": exists,
            "is_executable": bool(is_exec),
            "env": {
                "HDHOMERUN_BIN": os.getenv("HDHOMERUN_BIN"),
                "LD_LIBRARY_PATH": os.getenv("LD_LIBRARY_PATH"),
            },
            "library": {
                "path": lib_path,
                "exists": os.path.exists(lib_path),
            },
            "runtime_user": {
                "uid": os.getuid(),
                "gid": os.getgid(),
            },
        }

    async def readiness_check(self, timeout: int = 2) -> Dict[str, object]:
        info = self.binary_info()
        if not info["exists"] or not info["is_executable"]:
            return {"ready": False, "reason": "binary_missing_or_not_executable", "info": info}

        # Try invoking the binary without arguments; treat any returncode as invocation success
        exec_test = await self._run_raw([], timeout=timeout)
        if exec_test.get("timeout"):
            return {"ready": False, "reason": "timeout_running_binary", "info": info, "exec_test": exec_test}

        # Attempt discover but do not fail readiness if it errors (bridge networking may block broadcasts)
        discover_result = await self._run_raw(["discover"], timeout=timeout)

        return {
            "ready": True,
            "info": info,
            "exec_test": {
                "returncode": exec_test.get("returncode"),
                "stdout": exec_test.get("stdout", "")[:500],
                "stderr": exec_test.get("stderr", "")[:500],
            },
            "discover": {
                "ok": (discover_result.get("returncode") == 0),
                "returncode": discover_result.get("returncode"),
                "stdout": discover_result.get("stdout", "")[:500],
                "stderr": discover_result.get("stderr", "")[:500],
            }
        }

    async def get_sys_features(self, device: str) -> Dict[str, List[str]]:
        out = await self._run([device, "get", "/sys/features"])
        features: Dict[str, List[str]] = {}
        for line in out.splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                key = k.strip().replace("-", "_")
                values = [x for x in v.strip().split() if x]
                features[key] = values
        return features

    async def get_sys_hwmodel(self, device: str) -> str:
        out = await self._run([device, "get", "/sys/hwmodel"])
        return out.strip()

    async def get_sys_model(self, device: str) -> str:
        out = await self._run([device, "get", "/sys/model"])
        return out.strip()

    async def get_sys_version(self, device: str) -> str:
        out = await self._run([device, "get", "/sys/version"])
        return out.strip()

    async def get_tuner_streaminfo(self, device: str, tuner: int) -> Dict[str, object]:
        out = await self._run([device, "get", f"/tuner{tuner}/streaminfo"])
        programs: List[Dict[str, object]] = []
        tsid: Optional[str] = None
        onid: Optional[str] = None
        for line in out.splitlines():
            line = line.strip()
            if not line:
                continue
            if line.startswith("tsid="):
                tsid = line.split("=", 1)[1]
            elif line.startswith("onid="):
                onid = line.split("=", 1)[1]
            else:
                # Format A: "2124: 40 Boing HD"  => service_id: 2124, vchannel: 40, name: Boing HD
                m_a = re.match(r"^(\d+):\s*(\d+)\s+(.*)$", line)
                if m_a:
                    service_id = int(m_a.group(1))
                    vch = int(m_a.group(2))
                    name = (m_a.group(3) or "").strip()
                    programs.append({
                        "program": service_id,  # keep compatibility with prior shape
                        "service_id": service_id,
                        "vchannel": vch,
                        "name": name,
                        "raw": line,
                    })
                    continue
                # Format B: "program 40 Cine34 HD" or "program=40"
                m_b = re.match(r"^(?:program\s+|program=)(\d+)(?:\s+(.*))?$", line)
                if m_b:
                    prog_num = int(m_b.group(1))
                    prog_name = (m_b.group(2) or "").strip()
                    programs.append({
                        "program": prog_num,
                        "name": prog_name,
                        "raw": line,
                    })
                else:
                    # Preserve unknown lines
                    programs.append({"raw": line})
        return {"programs": programs, "tsid": tsid, "onid": onid}

    async def get_program_by_vchannel(self, device: str, tuner: int, vchannel: int) -> Dict[str, object]:
        # Resolve current program name by matching vchannel from streaminfo
        try:
            info = await self.get_tuner_streaminfo(device, tuner)
            entries = info.get("programs", [])
            for p in entries:
                try:
                    vch = int(p.get("vchannel")) if p.get("vchannel") is not None else None
                except Exception:
                    vch = None
                if vch is not None and vch == int(vchannel):
                    return {
                        "service_id": p.get("service_id") or p.get("program"),
                        "vchannel": vch,
                        "name": p.get("name"),
                        "raw": p.get("raw"),
                    }
            return {"vchannel": int(vchannel), "name": None}
        except Exception as e:
            return {"error": str(e)}

    async def get_item_raw(self, device: str, item: str, arg: Optional[str] = None) -> str:
        args = [device, "get", item]
        if arg is not None:
            args.append(str(arg))
        return await self._run(args)

    # Lineup
    async def get_lineup_network_id(self, device: str) -> str:
        return (await self.get_item_raw(device, "/lineup/network_id")).strip()

    async def get_lineup_scan(self, device: str) -> str:
        return (await self.get_item_raw(device, "/lineup/scan")).strip()

    async def parse_lineup_scan(self, device: str) -> Dict[str, object]:
        raw = await self.get_lineup_scan(device)
        # Expected formats:
        # state=complete progress=100% found=322
        # state=running progress=8% found=129
        result: Dict[str, object] = {
            "raw": raw,
            "state": None,
            "progress": None,
            "progress_percent": None,
            "found": None,
        }
        try:
            parts = raw.split()
            for p in parts:
                if p.startswith("state="):
                    result["state"] = p.split("=", 1)[1]
                elif p.startswith("progress="):
                    val = p.split("=", 1)[1]
                    result["progress"] = val
                    if val.endswith("%"):
                        try:
                            result["progress_percent"] = int(val[:-1])
                        except ValueError:
                            pass
                elif p.startswith("found="):
                    try:
                        result["found"] = int(p.split("=", 1)[1])
                    except ValueError:
                        result["found"] = None
        except Exception:
            # Keep raw for debugging
            pass
        return result

    async def start_lineup_scan_http(self, ip: str, source: Optional[str] = None) -> Dict[str, object]:
        # Triggers device-side full lineup scan and save via HTTP, similar to browser action
        # Example: http://<ip>/lineup.post?scan=start&source=Antenna
        src = source or "Antenna"
        url = f"http://{ip}/lineup.post?scan=start&source={src}"
        proc = await asyncio.create_subprocess_exec(
            "curl", "-sS", "-X", "POST", url,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await proc.communicate()
        ok = (proc.returncode == 0)
        return {
            "ok": ok,
            "url": url,
            "source": src,
            "stdout": stdout.decode().strip(),
            "stderr": stderr.decode().strip(),
            "returncode": proc.returncode,
        }

    # Sys
    async def get_sys_copyright(self, device: str) -> str:
        return (await self.get_item_raw(device, "/sys/copyright")).strip()

    async def get_sys_debug(self, device: str) -> str:
        return (await self.get_item_raw(device, "/sys/debug")).strip()

    async def get_sys_dvbc_modulation(self, device: str) -> str:
        return (await self.get_item_raw(device, "/sys/dvbc_modulation")).strip()

    async def get_sys_restart(self, device: str, resource: Optional[str] = None) -> str:
        # Some devices may expect a resource arg; pass if provided
        return (await self.get_item_raw(device, "/sys/restart", arg=resource)).strip()

    async def set_sys_restart(self, device: str, target: Optional[str] = "self") -> str:
        t = target if target else "self"
        out = await self._run([device, "set", "/sys/restart", t])
        return out.strip()

    async def restart_and_wait(self, device: str, target: str = "self", timeout: int = 60, interval: float = 2.0) -> Dict[str, object]:
        # Trigger restart and poll for device readiness by checking /sys/model
        result: Dict[str, object] = {"requested": None, "ready": False, "attempts": 0, "model": None, "error": None}
        try:
            result["requested"] = await self.set_sys_restart(device, target)
        except Exception as e:
            result["error"] = str(e)
            return result
        # Give the device a short window to go down
        await asyncio.sleep(3)
        import time
        deadline = time.time() + timeout
        attempts = 0
        last_err: Optional[str] = None
        while time.time() < deadline:
            try:
                model = await self.get_sys_model(device)
                if model:
                    result["ready"] = True
                    result["model"] = model
                    result["attempts"] = attempts
                    return result
            except Exception as e:
                last_err = str(e)
            attempts += 1
            await asyncio.sleep(interval)
        result["attempts"] = attempts
        result["error"] = last_err or "timeout"
        return result

    # Tuner
    async def get_tuner_channel(self, device: str, tuner: int) -> str:
        return (await self.get_item_raw(device, f"/tuner{tuner}/channel")).strip()

    async def get_tuner_channelmap(self, device: str, tuner: int) -> str:
        return (await self.get_item_raw(device, f"/tuner{tuner}/channelmap")).strip()

    async def get_tuner_debug(self, device: str, tuner: int) -> str:
        return (await self.get_item_raw(device, f"/tuner{tuner}/debug")).strip()

    async def get_tuner_filter(self, device: str, tuner: int) -> str:
        return (await self.get_item_raw(device, f"/tuner{tuner}/filter")).strip()

    async def get_tuner_lockkey(self, device: str, tuner: int) -> str:
        return (await self.get_item_raw(device, f"/tuner{tuner}/lockkey")).strip()

    async def get_tuner_program(self, device: str, tuner: int, program: int) -> str:
        return (await self.get_item_raw(device, f"/tuner{tuner}/program", arg=str(program))).strip()

    async def get_tuner_plpinfo(self, device: str, tuner: int) -> str:
        return (await self.get_item_raw(device, f"/tuner{tuner}/plpinfo")).strip()

    async def get_tuner_target(self, device: str, tuner: int) -> str:
        return (await self.get_item_raw(device, f"/tuner{tuner}/target")).strip()

    async def get_tuner_vchannel(self, device: str, tuner: int, vchannel: Optional[str] = None) -> str:
        return (await self.get_item_raw(device, f"/tuner{tuner}/vchannel", arg=vchannel)).strip()

    async def get_lineup_json(self, ip: str) -> Dict[str, object]:
        # Fetch http://<ip>/lineup.json using curl to avoid extra deps
        url = f"http://{ip}/lineup.json"
        proc = await asyncio.create_subprocess_exec(
            "curl", "-sS", url,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await proc.communicate()
        ok = (proc.returncode == 0)
        if not ok:
            raise RuntimeError(f"lineup.json fetch failed: {stderr.decode().strip()}")
        try:
            data = json.loads(stdout.decode())
        except Exception as e:
            raise RuntimeError(f"lineup.json parse error: {e}")
        return {"url": url, "data": data}

    async def get_discover_json(self, ip: str) -> Dict[str, object]:
        # Fetch http://<ip>/discover.json which includes TunerCount and device metadata
        url = f"http://{ip}/discover.json"
        proc = await asyncio.create_subprocess_exec(
            "curl", "-sS", url,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await proc.communicate()
        ok = (proc.returncode == 0)
        if not ok:
            raise RuntimeError(f"discover.json fetch failed: {stderr.decode().strip()}")
        try:
            data = json.loads(stdout.decode())
        except Exception as e:
            raise RuntimeError(f"discover.json parse error: {e}")
        return {"url": url, "data": data}

    async def get_tuner_program_current(self, device: str, tuner: int) -> str:
        # Returns current program selection, if any
        out = await self.get_item_raw(device, f"/tuner{tuner}/program")
        return out.strip()