// graph.js
(function () {
  window.visualizeHierarchicalGraph = function visualizeHierarchicalGraph(coloredGraph, dateMap, options = {}) {
    const { currentFilteredBranch = null } = options;

    const container = d3.select("#graph");
    container.html("");

    if (!coloredGraph || !Array.isArray(coloredGraph.nodes) || coloredGraph.nodes.length === 0) {
      container.append("div")
        .style("text-align", "center").style("padding", "20px").style("color", "#6c757d")
        .text("Generate a schedule to see the visualization");
      return;
    }

    // Group by branch
    const byBranch = {};
    coloredGraph.nodes.forEach(n => {
      (byBranch[n.branch] ||= []).push(n);
    });

    // Build hierarchical data
    const rootData = { name: currentFilteredBranch || "VITS", children: [] };
    Object.entries(byBranch).forEach(([branch, arr]) => {
      if (!currentFilteredBranch || branch === currentFilteredBranch) {
        rootData.children.push({
          name: branch,
          children: arr.map(c => ({
            name: c.name,
            id: c.id,
            branch: c.branch,
            date: dateMap[coloredGraph.colors[c.id]] || "TBD"
          }))
        });
      }
    });

    if (!rootData.children.length) {
      container.append("div")
        .style("text-align", "center").style("padding", "20px").style("color", "#6c757d")
        .text("No data for the selected branch");
      return;
    }

    // Unique dates for legend & colors
    const leaves = rootData.children.flatMap(b => b.children);
    const uniqueDates = Array.from(new Set(leaves.map(d => d.date))).filter(Boolean).sort();
    const colorScale = d3.scaleOrdinal().domain(uniqueDates).range(d3.schemeCategory10);

    // Dimensions
    const margin = { top: 120, right: 90, bottom: 60, left: 90 };
    const viewW = Math.max((container.node().getBoundingClientRect().width || 1200), 1200);
    const viewH = Math.max(900, 200 + leaves.length * 28);

    const svg = container.append("svg")
      .attr("width", "100%").attr("height", "100%")
      .attr("viewBox", `0 0 ${viewW} ${viewH}`)
      .attr("preserveAspectRatio", "xMidYMid meet");

    const rootG = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    const zoomLayer = rootG.append("g");

    // Layout
    const root = d3.hierarchy(rootData);
    const treeLayout = d3.tree().nodeSize([36, 220]).separation((a,b)=> a.parent===b.parent?1:1.4);
    treeLayout(root);

    // Links
    zoomLayer.selectAll(".link")
      .data(root.links())
      .enter().append("path")
      .attr("class", "link")
      .attr("d", d3.linkHorizontal().x(d => d.y).y(d => d.x));

    // Nodes
    const node = zoomLayer.selectAll(".node")
      .data(root.descendants())
      .enter().append("g")
      .attr("class", d => `node ${d.children ? "node--internal" : "node--leaf"}`)
      .attr("transform", d => `translate(${d.y},${d.x})`);

    // Branch circles
    node.filter(d => d.children).append("circle").attr("r", 12);

    node.filter(d => d.children).append("text")
      .attr("dy", -18).attr("text-anchor", "middle")
      .style("font-size", "16px").style("font-weight", "600")
      .text(d => d.data.name);

    // Course rectangles
    node.filter(d => !d.children)
      .append("rect")
      .attr("x", -90).attr("y", -22).attr("width", 180).attr("height", 44)
      .style("fill", d => d.data.date && colorScale.domain().includes(d.data.date) ? colorScale(d.data.date) : "#fff");

    node.filter(d => !d.children).append("text")
      .attr("dy", -4).attr("text-anchor", "middle")
      .style("font-size", "12px").style("font-weight", 600)
      .text(d => d.data.name);

    node.filter(d => !d.children && d.data.date).append("text")
      .attr("dy", 12).attr("text-anchor", "middle")
      .style("font-size", "11px").style("fill", "#333")
      .text(d => {
        const dt = new Date(d.data.date);
        return isNaN(dt) ? d.data.date :
          dt.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
      });

    node.filter(d => !d.children).append("title")
      .text(d => `Subject: ${d.data.name}\nBranch: ${d.data.branch}\nExam Date: ${d.data.date}`);

    // Title + legend
    const titleG = rootG.append("g").attr("transform", `translate(${(viewW - margin.left - margin.right)/2}, -70)`);
    titleG.append("text")
      .attr("text-anchor","middle").style("font-size","22px").style("font-weight","600")
      .text(currentFilteredBranch ? `${currentFilteredBranch} Exam Schedule` : "University Exam Schedule");
    titleG.append("text")
      .attr("y",22).attr("text-anchor","middle").style("font-size","13px").style("fill","#6c757d")
      .text(`Generated on ${new Date().toLocaleDateString()}`);

    const legend = rootG.append("g").attr("class","legend").attr("transform","translate(0,-20)");
    const item = legend.selectAll(".legend-item").data(uniqueDates).enter()
      .append("g").attr("class","legend-item")
      .attr("transform", (d,i)=>`translate(${i*180},0)`);
    item.append("rect").attr("width",14).attr("height",14).attr("y",-10).style("fill", d => colorScale(d));
    item.append("text").attr("x",20).text(d=>{
      const dt=new Date(d); return isNaN(dt)? d : dt.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
    });

    // Zoom
    const zoom = d3.zoom().scaleExtent([0.2,4]).on("zoom", (ev)=> zoomLayer.attr("transform", ev.transform));
    svg.call(zoom);
  };
})();
