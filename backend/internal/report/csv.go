package report

import (
	"encoding/csv"
	"fmt"
	"net/http"
	"strconv"
)

// writeCSV 以 CSV 输出报表（UTF-8 BOM，Excel 可直接打开）。
// name 为报表名，与 appID、日期范围共同构成下载文件名。
func writeCSV(w http.ResponseWriter, name, appID, from, to string, header []string, rows [][]string) {
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition",
		fmt.Sprintf(`attachment; filename="%s-%s-%s_%s.csv"`, name, appID, from, to))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("\uFEFF"))
	cw := csv.NewWriter(w)
	_ = cw.Write(header)
	_ = cw.WriteAll(rows)
	cw.Flush()
}

// csvFloat 格式化可空浮点（占比、跳出率）；nil 输出空串。
func csvFloat(v *float64) string {
	if v == nil {
		return ""
	}
	return strconv.FormatFloat(*v, 'f', 4, 64)
}

// csvInt 格式化整数指标。
func csvInt(v int64) string { return strconv.FormatInt(v, 10) }

// overviewCSVRows 把总览结果转为 CSV 数据行。
func overviewCSVRows(res *Overview) [][]string {
	return [][]string{{
		res.AppID, res.From, res.To,
		csvInt(res.PV), csvInt(res.UV), csvInt(res.IPCount),
		csvInt(res.Sessions), csvInt(res.Bounces), csvFloat(res.BounceRate),
	}}
}

// trendCSVRows 把趋势结果转为 CSV 数据行。
func trendCSVRows(items []TrendPoint) [][]string {
	rows := make([][]string, 0, len(items))
	for _, p := range items {
		rows = append(rows, []string{
			p.Date, csvInt(p.PV), csvInt(p.UV), csvInt(p.IPCount),
			csvInt(p.Sessions), csvFloat(p.BounceRate),
		})
	}
	return rows
}

// pagesCSVRows 把页面排行结果转为 CSV 数据行。
func pagesCSVRows(items []PageItem) [][]string {
	rows := make([][]string, 0, len(items))
	for _, p := range items {
		rows = append(rows, []string{p.URL, csvInt(p.PV), csvInt(p.UV), csvInt(p.Sessions)})
	}
	return rows
}

// devicesCSVRows 把设备维度结果转为 CSV 数据行。
func devicesCSVRows(res *DeviceResult) [][]string {
	var rows [][]string
	for _, group := range []struct {
		dimension string
		items     []DeviceItem
	}{
		{"browser", res.Browser},
		{"system", res.System},
		{"device", res.Device},
	} {
		for _, it := range group.items {
			rows = append(rows, []string{group.dimension, it.Value, csvInt(it.PV), csvInt(it.UV)})
		}
	}
	return rows
}

// entryCSVRows 把入口页排行转为 CSV 数据行。
func entryCSVRows(items []EntryItem) [][]string {
	rows := make([][]string, 0, len(items))
	for _, it := range items {
		rows = append(rows, []string{
			it.URL, csvInt(it.Sessions), csvInt(it.Bounces),
			csvFloat(it.BounceRate), csvFloat(it.Share),
		})
	}
	return rows
}

// exitCSVRows 把退出页排行转为 CSV 数据行。
func exitCSVRows(items []ExitItem) [][]string {
	rows := make([][]string, 0, len(items))
	for _, it := range items {
		rows = append(rows, []string{it.URL, csvInt(it.Sessions), csvFloat(it.Share)})
	}
	return rows
}
