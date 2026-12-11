"""Refit the cortical harmonics in sculpture.js. Optional, requires NumPy.

python tools/fit_cortex.py <folder of six GIFTI files> [--write]

Use tpl-fsaverage_hemi-{L,R}_den-41k_{sphere.surf,pial.surf,sulc.shape}.gii
from https://templateflow.s3.amazonaws.com/tpl-fsaverage/
See assets/models/brain-source.txt for attribution and license. The website
uses only the resulting formulas. No meshes or Python are needed at runtime.
"""

import argparse
import base64
import math
from pathlib import Path
import xml.etree.ElementTree as ET
import zlib

import numpy as np

DEGREE = 62
SCALES = np.array([.003, .003, .003, .0005] * 2)
SCRIPT = Path(__file__).resolve().parents[1] / "sculpture.js"


def read(folder, side, kind):
    path = folder / f"tpl-fsaverage_hemi-{side}_den-41k_{kind}.gii"
    arrays = []
    for field in ET.parse(path).findall("DataArray"):
        if (field.get("Endian") != "LittleEndian"
                or field.get("ArrayIndexingOrder") != "RowMajorOrder"
                or field.get("Encoding") != "GZipBase64Binary"):
            raise ValueError(f"Unexpected GIFTI format in {path}")
        dtype = {"NIFTI_TYPE_FLOAT32": "<f4", "NIFTI_TYPE_INT32": "<i4"}[field.get("DataType")]
        data = zlib.decompress(base64.b64decode(field.findtext("Data")), wbits=47)
        arrays.append(np.frombuffer(data, dtype).reshape(int(field.get("Dim0")), -1))
    return arrays


def harmonics(sphere):
    """Real spherical harmonics, grouped by azimuthal order to limit memory."""
    points = sphere.astype(np.float64)
    x, y, z = (points / np.linalg.norm(points, axis=1, keepdims=True)).T
    angle = np.arctan2(y, x)
    sine = np.sqrt(1 - z*z)
    diagonal = np.ones_like(z)
    for m in range(DEGREE + 1):
        if m:
            diagonal *= sine * math.sqrt((2*m + 1) / (2*m))
            azimuth = [np.cos(m*angle), np.sin(m*angle)]
        else:
            azimuth = [np.ones_like(z)]
        terms = len(azimuth)
        previous, current = np.zeros_like(z), diagonal * math.sqrt(terms)
        basis = np.empty((len(z), (DEGREE + 1 - m)*terms), 'f', order='F')
        for degree in range(m, DEGREE + 1):
            for j, component in enumerate(azimuth):
                basis[:, (degree - m)*terms + j] = current * component
            back = previous * math.sqrt((degree**2 - m*m)/(2*degree - 1)) if degree > m else 0
            scale = math.sqrt((2*degree + 3) / ((degree+1)**2 - m*m))
            previous, current = current, (math.sqrt(2*degree+1)*z*current - back) * scale
        yield basis


def fit(folder):
    fields = []
    sphere, faces = read(folder, "L", "sphere.surf")
    for side in "LR":
        coords, triangles = read(folder, side, "pial.surf")
        depths, = read(folder, side, "sulc.shape")
        if not np.array_equal(faces, triangles) or not np.array_equal(
                sphere, read(folder, side, "sphere.surf")[0]):
            raise ValueError("Pial surfaces must use the same registered sphere")
        fields.extend([coords, depths])
    target = np.column_stack(fields)
    # Integrate with barycentric area weights on the sphere, correcting
    # quadrature error with a second pass over the residual.
    a, b, c = (sphere[faces] / 100).transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    weights = np.bincount(faces.ravel(), np.repeat(area, 3))
    weights = (weights / weights.sum()).astype('f')[:, None]
    estimate = np.zeros_like(target)
    modes = []
    for iteration in range(2):
        residual = (target - estimate) * weights
        for m, basis in enumerate(harmonics(sphere)):
            correction = basis.T @ residual
            if iteration:
                modes[m] += correction
            else:
                modes.append(correction)
            estimate += basis @ correction

    quantized = [np.rint(row / SCALES).astype(int) for row in modes]
    estimate.fill(0)
    for row, basis in zip(quantized, harmonics(sphere), strict=True):
        estimate += basis @ (row * SCALES)
    for side, start in [("left", 0), ("right", 4)]:
        error = (target - estimate)[:, start:start+4]
        distance = np.linalg.norm(error[:, :3], axis=1)
        print(f"{side}: mean {distance.mean():.3f} mm, p95 {np.quantile(distance,.95):.3f} mm, "
              f"depth correlation {np.corrcoef(target[:,start+3], estimate[:,start+3])[0,1]:.5f}")
    return quantized


def format_modes(modes):
    lines = []
    for start in (0, 4):
        lines.append("        [")
        for row in modes:
            values = row[:, start:start+4].ravel()
            chunks = [','.join(map(str, values[i:i+40])) for i in range(0, len(values), 40)]
            lines.append("          [" + ",\n           ".join(chunks) + "],")
        lines.append("        ],")
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--write", action="store_true", help="replace the coefficient tables")
    args = parser.parse_args()
    result = fit(args.folder)
    if args.write:
        source = SCRIPT.read_text(encoding="utf-8")
        start = source.index("      const cortex=[\n") + len("      const cortex=[\n")
        stop = source.index("\n      ];", start)
        SCRIPT.write_text(source[:start] + format_modes(result) + source[stop:],
                          encoding="utf-8", newline="\n")
