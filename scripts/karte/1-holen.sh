#!/bin/sh
# Lädt die offenen Rohdaten nach .daten/ (rund 370 MB). Vorhandene Dateien bleiben. Lizenzen: docs/DATEN.md
set -e
cd "$(dirname "$0")/../.."
mkdir -p .daten
cd .daten
hol() { [ -s "$1" ] || { curl -sSfL --retry 3 -o "$1.teil" "$2" && mv "$1.teil" "$1"; }; }
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in admin_1_states_provinces roads railroads ports airports populated_places admin_0_countries land lakes rivers_lake_centerlines; do
  hol "ne_10m_$f.geojson" "$NE/ne_10m_$f.geojson"
done
hol pop.csv https://raw.githubusercontent.com/datasets/population/main/data/population.csv
hol gdp.csv https://raw.githubusercontent.com/datasets/gdp/main/data/gdp.csv
hol pop.gpkg.gz https://geodata-eu-central-1-kontur-public.s3.amazonaws.com/kontur_datasets/kontur_population_20231101_r4.gpkg.gz
hol ne2.zip https://naturalearth.s3.amazonaws.com/10m_raster/NE2_LR_LC_SR_W_DR.zip
[ -s pop.gpkg ] || gunzip -kf pop.gpkg.gz
[ -s NE2_LR_LC_SR_W_DR.tif ] || unzip -oq ne2.zip NE2_LR_LC_SR_W_DR.tif
