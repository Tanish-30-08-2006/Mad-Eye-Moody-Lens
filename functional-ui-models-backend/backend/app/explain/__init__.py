"""B1. Multi-method class-activation maps + faithfulness (docs/features/02-explainability.md).

Worker-only (imports torch lazily). Implemented here in ~300 lines instead of the
``grad-cam`` package: that package depends on ``opencv-python`` (whose 5.x replaces the
headless build and drops the Haar cascades the face cropper needs), matplotlib and
scikit-learn, none of which the worker image should carry.

* ``cam.py``          Grad-CAM, Grad-CAM++, EigenCAM, Score-CAM (top-k channels) on any
                      conv or transformer layer, with a reshape hook for token layers.
* ``faithfulness.py`` the "deletion" sanity check: hide the map's top cells, re-score.
* ``swin.py``         locating the explanation layer of the Swin image model.

Privacy is unchanged: maps are attention values; the browser draws them over the
user's own file, and no pixels are stored.
"""
